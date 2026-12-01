// Aplica el rediseño de marca: paleta, tipografía, pie de página, inicio y ocasiones. Es idempotente.
// Uso: node scripts/apply-redesign.mjs  (con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY del entorno de destino)
import { createClient } from "@supabase/supabase-js";
import { homeSections, occasionSections } from "./home-content.mjs";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
console.log("Destino:", process.env.NEXT_PUBLIC_SUPABASE_URL);

const merge = async (key, fn) => {
  const row = must(await db.from("site_settings").select("value").eq("key", key).maybeSingle(), key);
  must(await db.from("site_settings").upsert({ key, value: fn(row?.value ?? {}) }, { onConflict: "key" }), "upsert " + key);
};
await merge("brand", (v) => ({
  ...v, font_pair: "moderna",
  colors: { cream: "#FFF8F1", blush: "#F4DCC9", rose: "#F9C9A5", rose_deep: "#C4560A", chocolate: "#663D26", gold: "#F47B20" },
}));
await merge("contact", (v) => ({ ...v, city: v.city || "Cali, Valle del Cauca, Colombia" }));
await merge("footer", (v) => ({ ...v, text: "Repostería artesanal hecha a mano para sorprender, celebrar y compartir." }));

const ids = {};
for (const m of must(await db.from("media").select("id, path"), "media")) ids[m.path.split("/").pop().replace(/\.(webp|png|jpg)$/i, "").replace(/-[0-9a-f]{8}$/, "")] = m.id;

for (const [page, sections] of [["home", homeSections(ids)], ["ocasiones", occasionSections(ids)]]) {
  must(await db.from("page_sections").delete().eq("page", page), page + " del");
  must(await db.from("page_sections").insert(sections.map((s, sort) => ({
    page, type: s.type, label: s.label, variant: s.variant, sort, is_enabled: s.enabled ?? true, content: s.content, published_at: new Date().toISOString(),
  }))), page + " ins");
  console.log(`✓ ${page}: ${sections.length} secciones`);
}
