import { uploadMediaAction } from "@/app/admin/(panel)/medios/actions";

const MAX_SIDE = 2400;

/** Reduce una foto en el navegador (máx. 2400 px, WebP/JPEG) para que el envío sea liviano. Si algo falla, devuelve el original. */
async function shrink(file: File): Promise<File> {
  try {
    if (file.size < 600 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, type, 0.86));
    if (!blob || blob.size >= file.size || blob.type !== type) return file;
    const ext = type === "image/jpeg" ? "jpg" : "webp";
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + "." + ext, { type });
  } catch {
    return file;
  }
}

/** Sube imágenes de una en una (reducidas antes de enviarlas) y devuelve los ids de las que sí se guardaron. */
export async function uploadImages(files: File[], folder: string): Promise<{ ok: boolean; ids: string[]; error?: string }> {
  const ids: string[] = [];
  for (const original of files) {
    const file = await shrink(original);
    const fd = new FormData();
    fd.append("files", file);
    fd.append("folder", folder);
    try {
      const r = await uploadMediaAction(fd);
      if (!r.ok) return { ok: false, ids, error: r.error ?? "No se pudo subir la imagen." };
      ids.push(...(r.ids ?? []));
    } catch {
      return { ok: false, ids, error: `No se pudo subir «${original.name}». Revisa tu conexión e inténtalo de nuevo; las anteriores sí quedaron guardadas.` };
    }
  }
  return { ok: true, ids };
}
