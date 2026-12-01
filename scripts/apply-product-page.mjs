// Crea o actualiza (por slug) los 3 productos de demostración completos de la nueva ficha:
// galletas especiales, alfajores artesanales y desayuno sorpresa, con grupos de opciones e imágenes de toppings.
// Precios de PRUEBA (is_sample). Todo se edita luego desde el CRM. Es idempotente.
// Uso: node scripts/apply-product-page.mjs  (con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY del destino)
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
console.log("Destino:", process.env.NEXT_PUBLIC_SUPABASE_URL);

// ---------------------------------------------------------------- imágenes de toppings (generadas con Canva)
const TOPPINGS = {
  "frutos-rojos": "Frutos rojos frescos: fresas, frambuesas y arándanos",
  granola: "Granola dorada con avena", "chips-chocolate": "Chips de chocolate oscuro", "frutos-secos": "Frutos secos mezclados",
  yogur: "Yogur natural cremoso con menta", queso: "Cubos de queso", "crema-chantilli": "Crema chantillí batida",
  fresas: "Fresas frescas", kiwi: "Rodajas de kiwi", arequipe: "Arequipe artesanal", "coco-rallado": "Coco rallado",
  "cobertura-chocolate": "Chocolate derretido",
};
for (const [slug, alt] of Object.entries(TOPPINGS)) {
  const path = `fotos/topping-${slug}.webp`;
  const buffer = readFileSync(`supabase/seed-media/fotos/topping-${slug}.webp`);
  const meta = await sharp(buffer).metadata();
  const up = await db.storage.from("media").upload(path, buffer, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const row = { path, alt, folder: "fotos", width: meta.width, height: meta.height, mime: "image/webp", size_bytes: buffer.length, is_stock: false, source_name: "Imagen generada con Canva para Las Galletas de Tabo", license: "Uso autorizado por la marca" };
  const ex = must(await db.from("media").select("id").eq("path", path).maybeSingle(), "media");
  if (ex) must(await db.from("media").update(row).eq("id", ex.id), "media upd"); else must(await db.from("media").insert(row), "media ins");
}
const ids = {};
for (const m of must(await db.from("media").select("id, path"), "media")) ids[m.path.split("/").pop().replace(/\.(webp|png|jpg)$/i, "").replace(/-[0-9a-f]{8}$/, "")] = m.id;
const t = (s) => ids[`topping-${s}`] ?? null;
const cats = Object.fromEntries(must(await db.from("categories").select("id, slug"), "cats").map((c) => [c.slug, c.id]));

const opt = (key, name, price, topping, extra = {}) => ({ key, name, price, image_id: topping ? t(topping) : null, active: true, ...extra });
const dateField = (key, label, help) => ({ key, label, type: "date", required: true, help });
const dedicatoria = { key: "dedicatoria", label: "Dedicatoria para la tarjeta", type: "textarea", required: false, placeholder: "Ej. Feliz cumpleaños, Sofi. Con todo mi cariño.", maxLength: 200 };
const referencia = { key: "referencia", label: "Imagen de referencia", type: "image", required: false, help: "Opcional: una foto de la decoración o los colores que imaginas." };

const PRODUCTS = [
  {
    slug: "galletas-especiales-con-crema-y-frutas", name: "Galletas especiales con crema y frutas", cat: "galletas-personalizadas", kind: "estandar", sort: -3,
    short: "Galletas de mantequilla con crema chantillí y frutas frescas, hechas a mano por encargo.",
    desc: "Galletas de mantequilla horneadas al momento y coronadas con crema chantillí y frutas frescas.\n\nElige las frutas de la decoración y agrega los extras que quieras. Ideales para regalar, celebrar o compartir.",
    price: 24000, qlabel: "cajas", prep: [2, 3], prepText: "2 – 3 días", tags: ["galletas", "crema", "frutas"],
    badge: ["Galletas especiales", "cookie"],
    highlights: [{ icon: "box", text: "Incluye: galleta, crema y frutas" }, { icon: "clock", text: "Preparación 2 – 3 días" }, { icon: "heart", text: "Hechas a mano" }],
    includes: [{ icon: "cookie", label: "Galleta de mantequilla" }, { icon: "bowl", label: "Crema chantillí" }, { icon: "fruit", label: "Frutas frescas" }, { icon: "gift", label: "Empaque de regalo" }],
    variants: [["Caja x4", { Presentación: "Caja x4" }, 24000], ["Caja x6", { Presentación: "Caja x6" }, 34000]],
    fields: [dateField("fecha_entrega", "Fecha en que las necesitas", "Te confirmamos la entrega por WhatsApp."), dedicatoria, referencia],
    groups: [
      { key: "g_frutas", name: "Frutas de la decoración", description: "Elige hasta 2", type: "multiple", required: true, min: 1, max: 2, active: true,
        options: [opt("o_fresa", "Fresa", 0, "fresas"), opt("o_kiwi", "Kiwi", 0, "kiwi"), opt("o_arandano", "Frutos rojos", 0, "frutos-rojos")] },
      { key: "g_extras", name: "Agrega algo extra", description: "Personaliza y hazlo aún más especial", type: "multiple", required: false, min: 0, max: 0, active: true,
        options: [opt("o_chantilli", "Crema chantillí extra", 3000, "crema-chantilli"), opt("o_chocolate", "Cobertura de chocolate", 4000, "cobertura-chocolate"), opt("o_frutos_rojos", "Frutos rojos extra", 8000, "frutos-rojos"), opt("o_coco", "Coco rallado", 2000, "coco-rallado")] },
    ],
    images: ["tartaletas-fruta-portada", "letra-v-globo-cumpleanos-tartaletas", "alfajores-colores-capacillos"],
  },
  {
    slug: "alfajores-artesanales-de-arequipe", name: "Alfajores artesanales de arequipe", cat: "alfajores-artesanales", kind: "alfajor", sort: -2,
    short: "Suaves galletas de maicena rellenas de arequipe artesanal y azúcar glass.",
    desc: "Alfajores de maicena que se deshacen en la boca, rellenos con arequipe artesanal y espolvoreados con azúcar glass.\n\nElige la cobertura y la presentación. Se preparan por encargo para que lleguen frescos.",
    price: 18000, qlabel: "cajas", prep: [2, 3], prepText: "2 – 3 días", tags: ["alfajores", "arequipe"],
    badge: ["Alfajores artesanales", "heart"],
    highlights: [{ icon: "box", text: "Incluye: alfajores y caja" }, { icon: "clock", text: "Preparación 2 – 3 días" }, { icon: "heart", text: "Receta artesanal" }],
    includes: [{ icon: "cookie", label: "Galleta de maicena" }, { icon: "bowl", label: "Arequipe artesanal" }, { icon: "star", label: "Azúcar glass" }, { icon: "gift", label: "Caja de presentación" }],
    variants: [["Caja x6", { Presentación: "Caja x6" }, 18000], ["Caja x12", { Presentación: "Caja x12" }, 34000]],
    fields: [dateField("fecha_entrega", "Fecha en que los necesitas", "Te confirmamos la entrega por WhatsApp."), dedicatoria],
    groups: [
      { key: "g_cobertura", name: "Cobertura", description: "Elige una", type: "single", required: true, min: 1, max: 1, active: true,
        options: [opt("o_natural", "Natural con azúcar glass", 0, null), opt("o_coco", "Con coco rallado", 2000, "coco-rallado"), opt("o_choc", "Bañados en chocolate", 3000, "cobertura-chocolate")] },
      { key: "g_relleno", name: "Agrega algo extra", description: "Más sabor en cada bocado", type: "multiple", required: false, min: 0, max: 0, active: true,
        options: [opt("o_arequipe", "Arequipe extra", 3000, "arequipe"), opt("o_frutos_secos", "Frutos secos", 4000, "frutos-secos")] },
    ],
    images: ["alfajores-dulce-de-leche-portada", "alfajores-colores-capacillos", "cajas-alfajores-surtidas"],
  },
  {
    slug: "desayuno-sorpresa-especial", name: "Desayuno sorpresa especial", cat: "cajas-regalo", kind: "caja", sort: -1,
    short: "Incluye frutas frescas, yogur natural, huevo (a tu gusto) y presentación especial.",
    desc: "Un desayuno sorpresa lleno de detalle y sabor. Incluye frutas frescas, yogur natural, huevo (a tu gusto) y una presentación especial, ideal para sorprender en cualquier ocasión.\n\nIndícanos la dirección, la fecha y quién recibe, y nosotros nos encargamos del resto.",
    price: 95000, qlabel: "desayunos", prep: [3, 5], prepText: "3 – 5 días", tags: ["desayuno", "sorpresa", "regalo"],
    badge: ["Desayuno Sorpresa", "gift"], includesTitle: "Incluye",
    highlights: [{ icon: "box", text: "Incluye: frutas, yogur y huevo" }, { icon: "clock", text: "Preparación 3 – 5 días" }, { icon: "heart", text: "Ideal para sorprender" }],
    includes: [{ icon: "fruit", label: "Frutas frescas" }, { icon: "bowl", label: "Yogur natural" }, { icon: "egg", label: "Huevo (a tu gusto)" }, { icon: "gift", label: "Presentación especial" }],
    variants: [],
    fields: [
      { key: "ocasion", label: "Tipo de ocasión", type: "select", required: true, options: ["Cumpleaños", "Aniversario", "Día de la Madre", "Día del Padre", "Graduación", "Navidad", "San Valentín", "Otro"] },
      dateField("fecha_entrega", "Fecha de entrega", ""),
      { key: "direccion_entrega", label: "Dirección de entrega", type: "text", required: true, placeholder: "Cra 45 #10-25, apto 302, barrio…", maxLength: 160 },
      { key: "observaciones_entrega", label: "Observaciones de entrega", type: "textarea", required: false, maxLength: 250,
        placeholder: "Quién recibe, apartamento, torre, piso, instrucciones de acceso, portería, con quién dejar el pedido si no está…" },
      dedicatoria, referencia,
    ],
    groups: [
      { key: "g_toppings", name: "Agrega toppings adicionales", description: "Personaliza y hazlo aún más especial", type: "multiple", required: false, min: 0, max: 0, active: true,
        options: [opt("o_frutos_rojos", "Frutos rojos", 8000, "frutos-rojos"), opt("o_granola", "Granola", 5000, "granola"), opt("o_chips", "Chips de chocolate", 4000, "chips-chocolate"),
          opt("o_frutos_secos", "Frutos secos", 6000, "frutos-secos"), opt("o_yogur", "Yogur adicional", 7000, "yogur"), opt("o_queso", "Queso", 5000, "queso")] },
    ],
    images: ["desayuno-sorpresa-caja", "letra-v-globo-rosado", "cajas-alfajores-lazos-azul-plata"],
  },
];

for (const p of PRODUCTS) {
  const row = {
    slug: p.slug, name: p.name, short_description: p.short, description: p.desc, category_id: cats[p.cat] ?? null, kind: p.kind,
    price: p.price, compare_at_price: null, is_active: true, is_featured: true, is_sample: true, stock_status: "bajo_pedido",
    track_inventory: false, stock_quantity: null, min_quantity: 1, max_quantity: 20, quantity_step: 1, quantity_label: p.qlabel,
    prep_days_min: p.prep[0], prep_days_max: p.prep[1], prep_time_text: p.prepText, customization_fields: p.fields, tags: p.tags, sort: p.sort,
    badge_text: p.badge[0], badge_icon: p.badge[1], highlights: p.highlights, includes_title: p.includesTitle ?? "Incluye",
    includes: p.includes.map((i) => ({ ...i, visible: true })), option_groups: p.groups, info_text: "",
  };
  const ex = must(await db.from("products").select("id").eq("slug", p.slug).maybeSingle(), "product");
  let id;
  if (ex) { must(await db.from("products").update(row).eq("id", ex.id), "update " + p.slug); id = ex.id; }
  else id = must(await db.from("products").insert(row).select("id").single(), "insert " + p.slug).id;
  must(await db.from("product_images").delete().eq("product_id", id), "pi del");
  const imgs = p.images.map((s) => ids[s]).filter(Boolean);
  if (imgs.length) must(await db.from("product_images").insert(imgs.map((media_id, sort) => ({ product_id: id, media_id, sort }))), "pi ins");
  must(await db.from("product_variants").delete().eq("product_id", id), "pv del");
  if (p.variants.length) must(await db.from("product_variants").insert(p.variants.map(([name, options, price], sort) => ({ product_id: id, name, options, price, sort }))), "pv ins");
  console.log("✓", p.name, `(${imgs.length} fotos, ${p.groups.reduce((n, g) => n + g.options.length, 0)} opciones)`);
}

// El producto «Detalle de Día de la Madre» (fotos de la referencia visual) usa la misma estructura completa.
const src = PRODUCTS[2];
const madre = must(await db.from("products").select("id").eq("slug", "detalle-dia-de-la-madre-con-rosas").maybeSingle(), "madre");
if (madre) {
  must(await db.from("products").update({
    badge_text: src.badge[0], badge_icon: src.badge[1], highlights: src.highlights, includes_title: "Incluye",
    includes: src.includes.map((i) => ({ ...i, visible: true })), option_groups: src.groups, customization_fields: src.fields,
  }).eq("id", madre.id), "madre upd");
  // Las fotos del Día de la Madre también encabezan el desayuno sorpresa (como en la referencia).
  const fotos = must(await db.from("product_images").select("media_id").eq("product_id", madre.id).order("sort"), "madre fotos").map((x) => x.media_id);
  const des = must(await db.from("products").select("id").eq("slug", src.slug).single(), "des");
  const box = ids["desayuno-sorpresa-caja"];
  must(await db.from("product_images").delete().eq("product_id", des.id), "pi del");
  must(await db.from("product_images").insert([...fotos, box].filter(Boolean).map((media_id, sort) => ({ product_id: des.id, media_id, sort }))), "pi ins");
  console.log("✓ Detalle de Día de la Madre con la estructura completa");
}
