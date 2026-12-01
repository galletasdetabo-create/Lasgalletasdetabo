// Sube las fotos de la referencia visual, las asigna a productos y reaplica el inicio. Es idempotente.
// Uso: node scripts/apply-reference.mjs  (con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY del destino)
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { execFileSync } from "node:child_process";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
console.log("Destino:", process.env.NEXT_PUBLIC_SUPABASE_URL);

const PHOTOS = {
  "cat-galletas-especiales": "Galletas especiales: galleta en forma de corazón con frutas",
  "cat-alfajores-artesanales": "Alfajores artesanales",
  "cat-desayunos-snacks-sorpresas": "Desayunos, snacks y sorpresas",
  "cat-para-toda-ocasion": "Para todas las ocasiones",
  "desayuno-sorpresa-caja": "Caja de desayuno sorpresa con galletas, alfajores, tartaleta, jugo y fruta",
  "alfajores-dulce-de-leche-portada": "Alfajores con dulce de leche y azúcar en polvo",
  "tartaletas-fruta-portada": "Tartaletas de galleta con crema chantillí, fresa, kiwi y arándano",
};
for (const [slug, alt] of Object.entries(PHOTOS)) {
  const path = `fotos/${slug}.webp`;
  const buffer = readFileSync(`supabase/seed-media/fotos/${slug}.webp`);
  const meta = await sharp(buffer).metadata();
  const blur = `data:image/webp;base64,${(await sharp(buffer).resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer()).toString("base64")}`;
  const up = await db.storage.from("media").upload(path, buffer, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const row = { path, alt, folder: "fotos", width: meta.width, height: meta.height, mime: "image/webp", size_bytes: buffer.length, blur_data: blur, is_stock: false, source_name: "Fotografía de referencia de Las Galletas de Tabo", license: "Uso autorizado por la marca" };
  const ex = must(await db.from("media").select("id").eq("path", path).maybeSingle(), "media");
  if (ex) must(await db.from("media").update(row).eq("id", ex.id), "media upd"); else must(await db.from("media").insert(row), "media ins");
  console.log("✓", slug);
}
const ids = {};
for (const m of must(await db.from("media").select("id, path"), "media")) ids[m.path.split("/").pop().replace(/\.(webp|png|jpg)$/i, "")] = m.id;

// Foto principal de dos productos
for (const [slug, photo] of [["alfajores-de-maicena-con-dulce-de-leche", "alfajores-dulce-de-leche-portada"], ["caja-regalo-galletas-y-alfajores", "desayuno-sorpresa-caja"]]) {
  const p = must(await db.from("products").select("id").eq("slug", slug).maybeSingle(), slug);
  if (!p) { console.log("(sin producto)", slug); continue; }
  const cur = must(await db.from("product_images").select("media_id").eq("product_id", p.id).order("sort"), "pi").map((x) => x.media_id).filter((m) => m !== ids[photo]);
  must(await db.from("product_images").delete().eq("product_id", p.id), "pi del");
  must(await db.from("product_images").insert([ids[photo], ...cur].map((media_id, sort) => ({ product_id: p.id, media_id, sort }))), "pi ins");
  console.log("✓ foto principal", slug);
}
execFileSync("node", ["scripts/apply-redesign.mjs"], { stdio: "inherit" });
