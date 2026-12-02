import { expect, test } from "@playwright/test";
import { collectErrors } from "./helpers";

test.describe("Móvil", () => {
  for (const path of ["/", "/tienda", "/producto/galletas-personalizadas-a-tu-gusto", "/carrito", "/checkout", "/nosotros", "/contacto", "/preguntas-frecuentes", "/cuenta"]) {
    test(`sin desbordamiento horizontal: ${path}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      // Si algún elemento desborda, Chrome móvil "aleja" la página y innerWidth crece: se comparan ambos con el ancho real del dispositivo.
      const vw = page.viewportSize()!.width;
      const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
      expect(m.inner).toBe(vw);
      expect(m.scroll).toBeLessThanOrEqual(vw + 1);
      expect(errors).toEqual([]);
    });
  }

  test("menú móvil y carrito táctil", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menú" }).tap();
    const menu = page.getByRole("navigation", { name: "Menú móvil" });
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Productos" }).tap();
    await page.waitForURL("**/tienda");
    await page.getByRole("navigation", { name: "Categorías" }).getByRole("link", { name: "Alfajores artesanales" }).tap();
    await page.waitForURL("**/tienda/alfajores-artesanales");
    await page.getByRole("link", { name: /Alfajores de maicena con dulce de leche/ }).first().tap();
    await page.getByRole("button", { name: "Agregar al carrito" }).first().tap();
    const drawer = page.getByRole("dialog", { name: "Carrito de compras" });
    await expect(drawer).toBeVisible();
    const box = await drawer.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    await expect(drawer.getByRole("link", { name: /Comprar|Hacer mi pedido/ })).toHaveAttribute("href", /wa\.me|checkout/);
    await drawer.getByRole("button", { name: "Cerrar carrito" }).tap();
    await page.goto("/checkout");
    await expect(page.getByLabel(/Nombre de quien env.a/)).toBeVisible();
    // Campos con tamaño táctil y fuente de 16px (evita zoom en iOS)
    const fs = await page.getByLabel(/Nombre de quien env.a/).evaluate((el) => getComputedStyle(el).fontSize);
    expect(parseFloat(fs)).toBeGreaterThanOrEqual(16);
    await page.evaluate(() => localStorage.removeItem("lgt-cart-v1"));
  });
});
