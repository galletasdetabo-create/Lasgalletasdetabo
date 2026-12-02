import { devices, expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { ADMIN_STATE, anon, db, ensureAdminState } from "./helpers";

// Flujo real de subida de imágenes del CRM: biblioteca, selector de la galería, formatos, nombres raros, tamaños,
// persistencia y seguridad. La subida va directo del navegador a Supabase Storage con URL firmada.
test.describe("Subida de imágenes del CRM", () => {
  test.describe.configure({ timeout: 240_000 });
  const clean = async () => {
    const { data } = await db().from("media").select("id, path").like("path", "%e2e-subida%");
    for (const m of data ?? []) { await db().storage.from("media").remove([m.path]); await db().from("media").delete().eq("id", m.id); }
  };
  test.beforeAll(async ({ browser }) => { await clean(); await ensureAdminState(browser); });
  test.use({ storageState: ADMIN_STATE });

  const bad: string[] = [];
  test.beforeEach(({ page }) => {
    bad.length = 0;
    page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(`${r.status()} ${r.request().method()} ${r.url().slice(0, 120)}`); });
    page.on("pageerror", (e) => bad.push("pageerror: " + e.message));
  });
  test.afterAll(clean);

  const mk = async (fmt: "jpeg" | "png" | "webp", w = 800, h = 600) => {
    const base = sharp({ create: { width: w, height: h, channels: 3, background: "#d9a441" } });
    return fmt === "jpeg" ? base.jpeg().toBuffer() : fmt === "png" ? base.png().toBuffer() : base.webp().toBuffer();
  };
  const noisy = async (w: number, h: number, fmt: "jpeg" | "png") => {
    const raw = randomBytes(w * h * 3);
    const img = sharp(raw, { raw: { width: w, height: h, channels: 3 } });
    return fmt === "jpeg" ? img.jpeg({ quality: 100 }).toBuffer() : img.png({ compressionLevel: 0 }).toBuffer();
  };
  const upload = async (page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) => {
    await page.locator('input[type="file"]').first().setInputFiles(files);
  };

  test("formatos JPG, JPEG, PNG, WebP, varias a la vez y nombres con espacios, tildes y símbolos", async ({ page }) => {
    await page.goto("/admin/medios");
    await page.waitForLoadState("networkidle");
    await upload(page, [
      { name: "e2e-subida foto uno.jpg", mimeType: "image/jpeg", buffer: await mk("jpeg") },
      { name: "e2e-subida celebración niña ñandú (1).jpeg", mimeType: "image/jpeg", buffer: await mk("jpeg", 900, 700) },
      { name: "e2e-subida logo #2 & más.png", mimeType: "image/png", buffer: await mk("png") },
      { name: "e2e-subida imagen.webp", mimeType: "image/webp", buffer: await mk("webp") },
    ]);
    await expect(page.getByText("4 imagen(es) subida(s).")).toBeVisible({ timeout: 90_000 });
    const { data } = await db().from("media").select("id, path, mime, width, height, size_bytes, created_by").like("path", "%e2e-subida%");
    expect(data!.length).toBe(4);
    for (const m of data!) {
      expect(m.created_by).toBeTruthy();
      expect(m.width).toBeGreaterThan(0);
      // El archivo existe de verdad en el almacenamiento y se sirve públicamente
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${m.path}`;
      const r = await fetch(url);
      expect(r.status, m.path).toBe(200);
      expect((await r.arrayBuffer()).byteLength).toBe(m.size_bytes);
    }
    expect(data!.map((m) => m.path).join("|")).not.toMatch(/[ ñ()#&]/);
    expect(bad.filter((b) => !/\/_next\/image/.test(b))).toEqual([]);
    // Persisten al recargar
    await page.reload();
    await expect(page.getByText(/e2e subida/i).first()).toBeVisible();
  });

  test("foto pesada (~9 MB): se reduce en el navegador y se guarda", async ({ page }) => {
    await page.goto("/admin/medios");
    await page.waitForLoadState("networkidle");
    const big = await noisy(3000, 2000, "jpeg");
    expect(big.length).toBeGreaterThan(8 * 1024 * 1024);
    await upload(page, [{ name: "e2e-subida pesada.jpg", mimeType: "image/jpeg", buffer: big }]);
    await expect(page.getByText("1 imagen(es) subida(s).")).toBeVisible({ timeout: 120_000 });
    const { data } = await db().from("media").select("size_bytes").like("path", "%e2e-subida-pesada%").single();
    expect(data!.size_bytes).toBeLessThanOrEqual(10 * 1024 * 1024);
  });

  test("rechaza con mensajes claros: archivo > 10 MB no recodificable y formato no admitido", async ({ page }) => {
    await page.goto("/admin/medios");
    await page.waitForLoadState("networkidle");
    await upload(page, [{ name: "e2e-subida enorme.png", mimeType: "image/png", buffer: randomBytes(11 * 1024 * 1024) }]);
    await expect(page.getByText(/supera el tamaño máximo permitido/)).toBeVisible({ timeout: 60_000 });
    await upload(page, [{ name: "e2e-subida raro.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") }]);
    await expect(page.getByText(/formato de imagen no está admitido/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/revisa tu conexión/i)).toHaveCount(0);
  });

  test("galería de celebraciones: subir desde el selector, usar la imagen y que persista tras guardar y recargar", async ({ page }) => {
    await page.goto("/admin/contenido/home");
    await page.waitForLoadState("networkidle");
    const row = page.locator("li, article, div").filter({ hasText: "Galería de celebraciones" }).filter({ has: page.getByRole("button", { name: "Editar" }) }).last();
    await row.getByRole("button", { name: "Editar" }).click();
    await page.getByRole("button", { name: "Agregar", exact: true }).click(); // nuevo elemento vacío de la lista de imágenes
    await page.getByRole("button", { name: "Elegir" }).last().click();
    const dialog = page.getByRole("dialog", { name: "Biblioteca de medios" });
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles({ name: "e2e-subida galeria.png", mimeType: "image/png", buffer: await mk("png", 1000, 1000) });
    await expect(dialog.getByText("1 seleccionada(s)")).toBeVisible({ timeout: 60_000 });
    await dialog.getByRole("button", { name: /Usar imagen/ }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Guardar borrador" }).click();
    const { data: media } = await db().from("media").select("id").like("path", "%e2e-subida-galeria%").single();
    await expect.poll(async () => {
      const { data: sec } = await db().from("page_sections").select("draft_content").eq("page", "home").eq("type", "gallery").single();
      return JSON.stringify(sec!.draft_content ?? "");
    }, { timeout: 30_000 }).toContain(media!.id);
    await page.reload();
    await expect(page.getByText("Galería de celebraciones").first()).toBeVisible();
    // Deja la sección como estaba: descarta el borrador y quita la imagen de prueba
    await db().from("page_sections").update({ draft_content: null }).eq("page", "home").eq("type", "gallery");
    expect(bad.filter((b) => !/\/_next\/image/.test(b))).toEqual([]);
  });

  test("seguridad: sin sesión de equipo no se pueden crear URLs de subida ni escribir en el bucket", async () => {
    const a = anon();
    const signed = await a.storage.from("media").createSignedUploadUrl("general/e2e-subida-intruso.jpg");
    expect(signed.error).toBeTruthy();
    const direct = await a.storage.from("media").upload("general/e2e-subida-intruso2.jpg", await mk("jpeg"), { contentType: "image/jpeg" });
    expect(direct.error).toBeTruthy();
    const { count } = await db().from("media").select("id", { count: "exact", head: true }).like("path", "%intruso%");
    expect(count).toBe(0);
    const row = await a.from("media").insert({ path: "general/e2e-subida-intruso3.jpg", folder: "general", alt: "x" });
    expect(row.error).toBeTruthy();
  });

  test("las imágenes existentes siguen disponibles", async () => {
    const { data } = await db().from("media").select("path").not("path", "like", "%e2e-subida%").limit(5);
    expect(data!.length).toBeGreaterThan(0);
    for (const m of data!) {
      const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${m.path}`);
      expect(r.status, m.path).toBe(200);
    }
  });
});

test.describe("Subida de imágenes del CRM (móvil)", () => {
  test.describe.configure({ timeout: 120_000 });
  test.use({ viewport: devices["Pixel 7"].viewport, isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent, storageState: ADMIN_STATE });
  test("sube una foto desde la biblioteca en pantalla pequeña", async ({ page }) => {
    await page.goto("/admin/medios");
    await page.waitForLoadState("networkidle");
    const png = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#e5a58f" } }).png().toBuffer();
    await page.locator('input[type="file"]').first().setInputFiles({ name: "e2e-subida móvil.png", mimeType: "image/png", buffer: png });
    await expect(page.getByText("1 imagen(es) subida(s).")).toBeVisible({ timeout: 60_000 });
    const { count } = await db().from("media").select("id", { count: "exact", head: true }).like("path", "%e2e-subida-movil%");
    expect(count).toBe(1);
    const { data } = await db().from("media").select("id, path").like("path", "%e2e-subida%");
    for (const m of data ?? []) { await db().storage.from("media").remove([m.path]); await db().from("media").delete().eq("id", m.id); }
  });
});
