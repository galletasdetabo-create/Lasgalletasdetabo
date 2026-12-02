// Crea la «Galería de celebraciones» de la ficha de producto con 8 imágenes de reemplazo dibujadas en código
// (fondos cálidos con una galleta y «Tu foto aquí»). Se cambian luego desde el CRM (Contenido → Ficha de producto).
// Idempotente. Uso: node scripts/apply-product-gallery.mjs (con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY)
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
console.log("Destino:", process.env.NEXT_PUBLIC_SUPABASE_URL);

const PAL = [["#FBE3D3", "#F2B88F"], ["#FFF1DD", "#E9C27A"], ["#F8D9D2", "#D98E7C"], ["#F5E6D8", "#B98563"], ["#FDE8D8", "#F28C28"], ["#EFD9C6", "#8A5A44"], ["#FFEFD9", "#D9A441"], ["#F9DFD6", "#E5A58F"]];
const svg = (i) => {
  const [a, b] = PAL[i % PAL.length];
  const chips = [[455, 470], [545, 455], [500, 540], [430, 545], [575, 530], [510, 600], [470, 420]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="9" fill="#6A4437" opacity=".75" transform="rotate(${(x * 7) % 90} ${x} ${y})"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="1000" height="1000" fill="url(#g)"/>
  <circle cx="500" cy="500" r="190" fill="#E2A663"/><circle cx="500" cy="500" r="190" fill="none" stroke="#C98842" stroke-width="10"/>
  ${chips}
  <path d="M500 330c-25-40-85-18-70 28 12 36 70 70 70 70s58-34 70-70c15-46-45-68-70-28z" fill="#fff" opacity=".35" transform="translate(0 -10) scale(1)"/>
  <text x="500" y="800" text-anchor="middle" font-family="Georgia,serif" font-size="46" font-style="italic" fill="#6A4437" opacity=".85">Tu foto aquí</text>
  <text x="500" y="850" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" fill="#6A4437" opacity=".6">Galería ${i + 1} · cámbiala desde el CRM</text>
</svg>`;
};

const ids = [];
for (let i = 0; i < 8; i++) {
  const buffer = await sharp(Buffer.from(svg(i))).webp({ quality: 82 }).toBuffer();
  const path = `fotos/galeria-ejemplo-${i + 1}.webp`;
  const up = await db.storage.from("media").upload(path, buffer, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const row = { path, alt: `Imagen de ejemplo ${i + 1} de la galería (reemplazar)`, folder: "fotos", width: 1000, height: 1000, mime: "image/webp", size_bytes: buffer.length, is_stock: false, source_name: "Imagen de reemplazo generada en código", license: "Propia" };
  const ex = must(await db.from("media").select("id").eq("path", path).maybeSingle(), "media");
  if (ex) { must(await db.from("media").update(row).eq("id", ex.id), "media upd"); ids.push(ex.id); }
  else ids.push(must(await db.from("media").insert(row).select("id").single(), "media ins").id);
}

const content = { eyebrow: "Momentos que celebramos", title: "Galería de celebraciones", images: ids.map((image) => ({ image })) };
const ex = must(await db.from("page_sections").select("id").eq("page", "producto").eq("type", "gallery").maybeSingle(), "sec");
if (ex) must(await db.from("page_sections").update({ content, draft_content: null, is_enabled: true, variant: "mosaic" }).eq("id", ex.id), "sec upd");
else must(await db.from("page_sections").insert({ page: "producto", type: "gallery", label: "Galería de celebraciones", variant: "mosaic", sort: 0, is_enabled: true, content, published_at: new Date().toISOString() }), "sec ins");
console.log("Galería de la ficha lista");
