"use server";
import { inspectImage, stripJpegMetadata } from "@/lib/images";
import { z } from "zod";
import { logActivity, requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { publicMediaUrl } from "@/lib/media";
import { refreshPublic } from "@/lib/admin/revalidate";
import { slugify } from "@/lib/format";

const MAX = 10 * 1024 * 1024;

export interface MediaItem {
  id: string;
  url: string;
  path: string;
  alt: string;
  folder: string;
  width: number | null;
  height: number | null;
  mime: string | null;
  size_bytes: number | null;
  is_stock: boolean;
  source_name: string | null;
  source_url: string | null;
  author: string | null;
  license: string | null;
  created_at: string;
  uses: number;
}

export async function listMediaAction(): Promise<MediaItem[]> {
  await requireStaff();
  const db = await createSessionClient();
  const [{ data }, { data: usage }] = await Promise.all([
    db.from("media").select("*").order("created_at", { ascending: false }),
    db.rpc("media_usage_counts"),
  ]);
  const uses = new Map((usage ?? []).map((u: { media_id: string; uses: number }) => [u.media_id, Number(u.uses)]));
  return (data ?? []).map((m) => ({ ...m, url: publicMediaUrl(m.bucket, m.path), uses: uses.get(m.id) ?? 0 }));
}

export async function mediaUsageAction(id: string) {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return [];
  const { data } = await (await createSessionClient()).rpc("media_usage", { p_media_id: id });
  return (data ?? []) as { kind: string; ref_id: string; label: string }[];
}

async function processImage(file: File) {
  if (file.size > MAX) throw new Error(`«${file.name}» supera 10 MB.`);
  const input = new Uint8Array(await file.arrayBuffer());
  const info = inspectImage(input);
  if (!info) throw new Error(`«${file.name}»: formato no permitido (usa JPG, PNG, WebP o AVIF).`);
  // El tamaño de entrega lo ajusta el optimizador de imágenes; aquí solo se guarda el original sin metadatos.
  const buffer = info.format === "jpeg" ? stripJpegMetadata(input) : input;
  return { buffer, mime: info.mime, ext: info.ext, width: info.width, height: info.height, blur: null as string | null };
}

export async function uploadMediaAction(form: FormData): Promise<{ ok: boolean; error?: string; ids?: string[] }> {
  const user = await requireStaff();
  const folder = slugify(String(form.get("folder") || "general")) || "general";
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { ok: false, error: "Selecciona al menos una imagen." };
  if (files.length > 20) return { ok: false, error: "Sube máximo 20 imágenes a la vez." };
  const db = await createSessionClient();
  const ids: string[] = [];
  for (const file of files) {
    try {
      const img = await processImage(file);
      const base = slugify(file.name.replace(/\.[a-z0-9]+$/i, "")) || "imagen";
      const path = `${folder}/${base}-${crypto.randomUUID().slice(0, 8)}.${img.ext}`;
      const up = await db.storage.from("media").upload(path, img.buffer, { contentType: img.mime, cacheControl: "31536000" });
      if (up.error) throw new Error(up.error.message);
      const { data, error } = await db.from("media").insert({
        path, folder, alt: String(form.get("alt") || base.replace(/-/g, " ")), width: img.width, height: img.height, mime: img.mime, size_bytes: img.buffer.length, blur_data: img.blur, created_by: user.id,
      }).select("id").single();
      if (error) throw new Error(error.message);
      ids.push(data.id);
    } catch (e) {
      return { ok: false, error: (e as Error).message, ids };
    }
  }
  await logActivity(user, "subió imágenes", "medios", null, { cantidad: ids.length, carpeta: folder });
  refreshPublic("media");
  return { ok: true, ids };
}

/* ------------------------------------------------------------------------------------------------
 * Subida directa: el navegador envía el archivo a Supabase Storage con una URL firmada de un solo uso,
 * sin pasar por el dominio del sitio (el firewall de Cloudflare bloquea al azar cuerpos binarios grandes
 * con un 403). El servidor solo autoriza, y después verifica y registra lo que quedó guardado.
 * ---------------------------------------------------------------------------------------------- */
const ALLOWED_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
const PATH_RE = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*\.(jpg|png|webp|avif)$/;

export async function prepareUploadAction(input: { name: string; size: number; type: string; folder: string }): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string; code: "forbidden" | "too_large" | "bad_type" | "storage" }> {
  const user = await requireStaff();
  const ext = ALLOWED_TYPES[String(input.type)];
  if (!ext) return { ok: false, code: "bad_type", error: "Este formato de imagen no está admitido (usa JPG, PNG, WebP o AVIF)." };
  if (!(input.size > 0) || input.size > MAX) return { ok: false, code: "too_large", error: "La imagen supera el tamaño máximo permitido (10 MB)." };
  const folder = slugify(String(input.folder || "general")) || "general";
  const base = slugify(String(input.name || "").replace(/\.[a-z0-9]+$/i, "")) || "imagen";
  const path = `${folder}/${base}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const { data, error } = await (await createSessionClient()).storage.from("media").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[medios] createSignedUploadUrl", { user: user.id, path, error: error?.message });
    const denied = /row-level security|not authorized|forbidden|unauthorized/i.test(error?.message ?? "");
    return { ok: false, code: denied ? "forbidden" : "storage", error: denied ? "No tienes autorización para subir imágenes." : "No fue posible preparar la subida. Inténtalo nuevamente." };
  }
  return { ok: true, path, token: data.token };
}

/** Verifica el archivo ya guardado (formato real, tamaño) y lo registra en la biblioteca. Si no es válido, lo borra. */
export async function registerUploadAction(input: { path: string; folder: string; alt?: string }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const user = await requireStaff();
  const path = String(input.path || "");
  if (!PATH_RE.test(path)) return { ok: false, error: "Ruta de imagen inválida." };
  const db = await createSessionClient();
  const dl = await db.storage.from("media").download(path);
  if (dl.error || !dl.data) {
    console.error("[medios] download tras subir", { path, error: dl.error?.message });
    return { ok: false, error: "No fue posible guardar la imagen. Inténtalo nuevamente." };
  }
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const info = bytes.length <= MAX ? inspectImage(bytes) : null;
  if (!info) {
    await db.storage.from("media").remove([path]);
    return { ok: false, error: bytes.length > MAX ? "La imagen supera el tamaño máximo permitido (10 MB)." : "Este formato de imagen no está admitido." };
  }
  const folder = path.split("/")[0];
  const { data: dup } = await db.from("media").select("id").eq("path", path).maybeSingle();
  if (dup) return { ok: true, id: dup.id };
  const base = path.split("/")[1].replace(/-[0-9a-f]{8}\.[a-z0-9]+$/, "");
  const { data, error } = await db.from("media").insert({
    path, folder, alt: String(input.alt || base.replace(/-/g, " ")).slice(0, 300), width: info.width, height: info.height, mime: info.mime, size_bytes: bytes.length, created_by: user.id,
  }).select("id").single();
  if (error || !data) {
    console.error("[medios] insert media", { path, error: error?.message });
    await db.storage.from("media").remove([path]);
    return { ok: false, error: "No fue posible guardar la imagen. Inténtalo nuevamente." };
  }
  await logActivity(user, "subió imágenes", "medios", data.id, { cantidad: 1, carpeta: folder });
  refreshPublic("media");
  return { ok: true, id: data.id };
}

const UpdateSchema = z.object({
  id: z.uuid(),
  alt: z.string().trim().max(300),
  folder: z.string().trim().max(60),
  is_stock: z.boolean(),
  source_name: z.string().trim().max(120).nullable(),
  source_url: z.union([z.url().max(500), z.literal("")]).nullable(),
  author: z.string().trim().max(160).nullable(),
  license: z.string().trim().max(300).nullable(),
});

export async function updateMediaAction(input: unknown) {
  const user = await requireStaff();
  const p = UpdateSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Revisa los datos (la URL de la fuente debe ser válida)." };
  const { id, ...rest } = p.data;
  const { error } = await (await createSessionClient()).from("media").update({ ...rest, folder: slugify(rest.folder) || "general", source_url: rest.source_url || null }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo guardar." };
  await logActivity(user, "editó imagen", "medios", id);
  refreshPublic("media", "catalog", "sections", "settings");
  return { ok: true };
}

/** Sustituye el archivo conservando el mismo id (el archivo nuevo ya fue subido con prepareUploadAction). */
export async function replaceMediaAction(input: { id: string; path: string }) {
  const user = await requireStaff();
  const id = String(input.id);
  const path = String(input.path || "");
  if (!z.uuid().safeParse(id).success || !PATH_RE.test(path)) return { ok: false, error: "Datos inválidos." };
  const db = await createSessionClient();
  const { data: m } = await db.from("media").select("path").eq("id", id).single();
  if (!m) return { ok: false, error: "Imagen no encontrada." };
  const dl = await db.storage.from("media").download(path);
  if (dl.error || !dl.data) return { ok: false, error: "No fue posible guardar la imagen. Inténtalo nuevamente." };
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const info = bytes.length <= MAX ? inspectImage(bytes) : null;
  if (!info) { await db.storage.from("media").remove([path]); return { ok: false, error: "Este formato de imagen no está admitido." }; }
  const { error } = await db.from("media").update({ path, width: info.width, height: info.height, mime: info.mime, size_bytes: bytes.length, blur_data: null, is_stock: false, source_name: null, source_url: null, author: null, license: null }).eq("id", id);
  if (error) { console.error("[medios] replace", error.message); await db.storage.from("media").remove([path]); return { ok: false, error: "No fue posible guardar la imagen. Inténtalo nuevamente." }; }
  if (m.path !== path) await db.storage.from("media").remove([m.path]);
  await logActivity(user, "reemplazó imagen", "medios", id);
  refreshPublic("media", "catalog", "sections", "settings");
  return { ok: true };
}

export async function deleteMediaAction(id: string) {
  const user = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Id inválido." };
  const db = await createSessionClient();
  const { data: usage } = await db.rpc("media_usage", { p_media_id: id });
  if (usage?.length) return { ok: false, error: `No se puede eliminar: se usa en ${usage.length} lugar(es).` };
  const { data: m } = await db.from("media").select("path").eq("id", id).single();
  if (!m) return { ok: false, error: "Imagen no encontrada." };
  const { error } = await db.from("media").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar (puede estar en uso)." };
  await db.storage.from("media").remove([m.path]);
  await logActivity(user, "eliminó imagen", "medios", id, { path: m.path });
  refreshPublic("media");
  return { ok: true };
}
