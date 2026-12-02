// Franja de categorías: sube los 4 iconos (recortes sin texto de las ilustraciones originales) y los asigna a la sección
// «Franja de categorías» de Inicio. Los nombres se escriben como texto (editables en el CRM). Idempotente.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import sharp from "sharp";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
const ICONS = [
  ["galletas-especiales", "Galletas Especiales", "/tienda/galletas-personalizadas"],
  ["alfajores-artesanales", "Alfajores artesanales", "/tienda/alfajores-artesanales"],
  ["desayunos-snacks-sorpresas", "Desayunos Sorpresas", "/tienda/cajas-regalo"],
  ["para-toda-ocasion", "Para Todas las Ocasiones", "/ocasiones"],
];
const items = [];
for (const [slug, title, href] of ICONS) {
  const path = `fotos/icono-${slug}.webp`;
  const buffer = readFileSync(`supabase/seed-media/fotos/icono-${slug}.webp`);
  const meta = await sharp(buffer).metadata();
  must(await db.storage.from("media").upload(path, buffer, { contentType: "image/webp", upsert: true, cacheControl: "31536000" }) , "up");
  const row = { path, alt: title, folder: "fotos", width: meta.width, height: meta.height, mime: "image/webp", size_bytes: buffer.length, is_stock: false, source_name: "Ilustración de marca (recorte sin texto)", license: "Uso autorizado por la marca" };
  const ex = must(await db.from("media").select("id").eq("path", path).maybeSingle(), "media");
  const id = ex ? (must(await db.from("media").update(row).eq("id", ex.id), "upd"), ex.id) : must(await db.from("media").insert(row).select("id").single(), "ins").id;
  items.push({ title, image: id, href });
}
const sec = must(await db.from("page_sections").select("id, content").eq("page", "home").eq("type", "categories").neq("variant", "cards").order("sort").limit(1).maybeSingle(), "sec");
if (!sec) throw new Error("No hay sección de categorías en Inicio");
must(await db.from("page_sections").update({ content: { ...sec.content, items }, draft_content: null }).eq("id", sec.id), "sec upd");
console.log("Franja actualizada");
