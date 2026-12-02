import { prepareUploadAction, registerUploadAction } from "@/app/admin/(panel)/medios/actions";
import { createBrowserSupabase } from "@/lib/supabase/browser";

const MAX_SIDE = 2400;
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export type UploadFailure = "session" | "forbidden" | "too_large" | "bad_type" | "rate" | "storage" | "network";
const MESSAGES: Record<UploadFailure, string> = {
  session: "Tu sesión ha expirado. Inicia sesión nuevamente.",
  forbidden: "No tienes autorización para subir imágenes.",
  too_large: "La imagen supera el tamaño máximo permitido (10 MB).",
  bad_type: "Este formato de imagen no está admitido (usa JPG, PNG, WebP o AVIF).",
  rate: "Hay demasiadas solicitudes seguidas. Espera un momento e inténtalo de nuevo.",
  storage: "No fue posible guardar la imagen. Inténtalo nuevamente.",
  network: "No se pudo establecer comunicación con el servidor. Revisa tu conexión e inténtalo de nuevo.",
};

/** Convierte un fallo de red/almacenamiento en un código claro (sin exponer detalles técnicos al usuario). */
function classify(status: number | undefined, message = ""): UploadFailure {
  if (status === 401) return "session";
  if (status === 403 || /row-level security|unauthorized/i.test(message)) return "forbidden";
  if (status === 413) return "too_large";
  if (status === 415) return "bad_type";
  if (status === 429) return "rate";
  if (status === undefined && /fetch|network|load failed/i.test(message)) return "network";
  return "storage";
}

function statusOf(err: unknown): number | undefined {
  const e = err as { status?: number; statusCode?: string | number };
  const n = Number(e.status ?? e.statusCode);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Reduce y limpia la foto en el navegador (máx. 2400 px; al recodificar se eliminan los metadatos EXIF). Si no se puede, usa el original. */
async function prepareBlob(file: File): Promise<{ blob: Blob; type: string }> {
  const keep = { blob: file as Blob, type: file.type };
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, type, 0.86));
    if (!blob || blob.type !== type) return keep;
    // Un PNG/WebP pequeño y ya optimizado se conserva tal cual si recodificarlo no lo reduce.
    if (blob.size >= file.size && file.size < 600 * 1024 && scale === 1 && file.type !== "image/jpeg") return keep;
    return { blob, type };
  } catch {
    return keep;
  }
}

const extFor = (type: string, original: File) => (type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : (original.name.split(".").pop() ?? "png").toLowerCase());

export interface UploadResult { ok: boolean; ids: string[]; error?: string; code?: UploadFailure }

/** Sube imágenes de una en una directo a Supabase Storage (URL firmada), las verifica en el servidor y las registra. */
export async function uploadImages(files: File[], folder: string): Promise<UploadResult> {
  const ids: string[] = [];
  const supabase = createBrowserSupabase();
  const fail = (code: UploadFailure, name: string): UploadResult => ({ ok: false, ids, code, error: files.length > 1 ? `«${name}»: ${MESSAGES[code]}` : MESSAGES[code] });
  for (const original of files) {
    if (!TYPES.includes(original.type)) return fail("bad_type", original.name);
    const { blob, type } = await prepareBlob(original);
    if (blob.size > MAX_BYTES) return fail("too_large", original.name);
    let prep;
    try {
      prep = await prepareUploadAction({ name: original.name.replace(/\.[a-z0-9]+$/i, "") + "." + extFor(type, original), size: blob.size, type, folder });
    } catch (e) {
      console.error("[subida] prepareUploadAction", e);
      return fail("network", original.name);
    }
    if (!prep.ok) return { ok: false, ids, code: prep.code, error: prep.error };
    const up = await supabase.storage.from("media").uploadToSignedUrl(prep.path, prep.token, blob, { contentType: type, cacheControl: "31536000" });
    if (up.error) {
      const status = statusOf(up.error);
      console.error("[subida] uploadToSignedUrl", { status, message: up.error.message });
      return fail(classify(status, up.error.message), original.name);
    }
    let reg;
    try {
      reg = await registerUploadAction({ path: prep.path, folder });
    } catch (e) {
      console.error("[subida] registerUploadAction", e);
      return fail("network", original.name);
    }
    if (!reg.ok) return { ok: false, ids, error: reg.error };
    ids.push(reg.id);
  }
  return { ok: true, ids };
}

/** Sube un archivo para reemplazar una imagen existente y devuelve la ruta lista para replaceMediaAction. */
export async function uploadForReplace(file: File, folder: string): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  if (!TYPES.includes(file.type)) return { ok: false, error: MESSAGES.bad_type };
  const { blob, type } = await prepareBlob(file);
  if (blob.size > MAX_BYTES) return { ok: false, error: MESSAGES.too_large };
  try {
    const prep = await prepareUploadAction({ name: file.name.replace(/\.[a-z0-9]+$/i, "") + "." + extFor(type, file), size: blob.size, type, folder });
    if (!prep.ok) return { ok: false, error: prep.error };
    const up = await createBrowserSupabase().storage.from("media").uploadToSignedUrl(prep.path, prep.token, blob, { contentType: type, cacheControl: "31536000" });
    if (up.error) return { ok: false, error: MESSAGES[classify(statusOf(up.error), up.error.message)] };
    return { ok: true, path: prep.path };
  } catch {
    return { ok: false, error: MESSAGES.network };
  }
}
