// Contenido inicial de la página de producto (etiqueta, destacados, «Incluye») para el producto del Día de la Madre.
// Todo se edita luego en el CRM, producto por producto. Con --demo-addons agrega adicionales de PRUEBA (solo para entornos locales).
import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
console.log("Destino:", process.env.NEXT_PUBLIC_SUPABASE_URL);
const patch = {
  badge_text: "Detalle sorpresa", badge_icon: "gift",
  highlights: [
    { icon: "clock", text: "Preparación 3 – 5 días" },
    { icon: "heart", text: "Ideal para sorprender" },
  ],
  includes_title: "Incluye",
  includes: [
    { icon: "cookie", label: "Letra decorada con crema y frutas" },
    { icon: "heart", label: "Rosas rojas" },
    { icon: "balloon", label: "Globo personalizado" },
    { icon: "gift", label: "Tartaletas y galletas empacadas" },
  ],
};
if (process.argv.includes("--demo-addons")) {
  patch.addons = [
    { key: "demo_frutos", name: "Frutos rojos (prueba)", price: 8000, image_id: null },
    { key: "demo_granola", name: "Granola (prueba)", price: 5000, image_id: null },
    { key: "demo_chips", name: "Chips de chocolate (prueba)", price: 4000, image_id: null },
  ];
}
const r = await db.from("products").update(patch).eq("slug", "detalle-dia-de-la-madre-con-rosas");
if (r.error) throw new Error(r.error.message);
console.log("✓ producto actualizado");
