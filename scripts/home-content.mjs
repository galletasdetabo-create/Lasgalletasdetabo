// Contenido inicial de la página de inicio y de la de ocasiones (editable después desde el CRM).
// Estructura: portada, franja de categorías, productos, banda de cotización, ocasiones y pasos para pedir.
export function homeSections(ids) {
  const img = (s) => ids[s] ?? null;
  return [
    { type: "hero", label: "Portada", variant: "split", content: {
      slides: [{
        bg: img("hero-fondo-2"), image: img("hero-producto-2"),
        eyebrow: "Repostería artesanal", title: "Detalles dulces para cada ocasión",
        text: "Galletas, alfajores y detalles hechos con mucho amor, ideales para sorprender, celebrar y compartir.",
        cta_primary_label: "Ver productos", cta_primary_href: "/tienda",
        cta_secondary_label: "Pedir por WhatsApp", cta_secondary_href: "whatsapp:",
      }] } },
    { type: "categories", label: "Franja de categorías", variant: "default", content: {
      title: "Categorías",
      items: [
        { title: "Galletas decoradas", image: img("galleta-recorte"), href: "/tienda/galletas-personalizadas" },
        { title: "Alfajores artesanales", image: img("alfajor-recorte"), href: "/tienda/alfajores-artesanales" },
        { title: "Regalos y cajas", image: img("cajas-alfajores-surtidas"), href: "/tienda/cajas-regalo" },
        { title: "Para toda ocasión", image: img("letra-m-globo-fucsia"), href: "/ocasiones" },
      ] } },
    { type: "featured_products", label: "Nuestros productos", variant: "grid", content: {
      eyebrow: "hechos a mano", title: "Nuestros productos",
      intro: "Elige tu favorito y agrégalo al carrito. Lo preparamos por encargo y coordinamos contigo la entrega.",
      source: "featured", limit: 6, cta_label: "Ver todos los productos", cta_href: "/tienda" } },
    { type: "whatsapp_cta", label: "Banda de cotización", variant: "default", content: {
      eyebrow: "¿tienes una ocasión especial?", title: "Arma tu pedido personalizado",
      text: "Cumpleaños, aniversarios, detalles sorpresa y más. Cuéntanos tu idea y la hacemos realidad.",
      button_label: "Cotiza por WhatsApp", message: "¡Hola! Quiero cotizar un pedido personalizado en Las Galletas de Tabo.", image: img("plato-corazon") } },
    { type: "categories", label: "Ocasiones", variant: "cards", content: occasions(img, "Celebra cada ocasión", "para cada momento", "Encuentra el detalle ideal según lo que quieres celebrar.") },
    { type: "steps", label: "Cómo pedir", variant: "default", content: {
      eyebrow: "así de fácil", title: "Pide en cuatro pasos",
      intro: "Todo se prepara por encargo, con cariño y atención a cada detalle.",
      items: [
        { title: "Elige", text: "Explora los productos y agrégalos al carrito." },
        { title: "Cuéntanos", text: "Dinos para quién es, la ocasión y el mensaje que quieres enviar." },
        { title: "Envía tu pedido", text: "Lo recibimos por WhatsApp y confirmamos disponibilidad, entrega y pago." },
        { title: "Celebra", text: "Entregamos tu detalle en el horario acordado." },
      ], cta_label: "Empezar mi pedido", cta_href: "/tienda" } },
  ];
}

function occasions(img, title, eyebrow, intro) {
  return {
    eyebrow, title, intro,
    items: [
      { title: "Cumpleaños", text: "Letras, números y galletas para el cumpleañero.", image: img("letra-globo-negro-feliz-cumpleanos"), href: "/tienda/galletas-cumpleanos", link_label: "Ver cumpleaños" },
      { title: "Aniversarios", text: "Detalles románticos para fechas que se recuerdan.", image: img("letra-fruta-tablero-plateado"), href: "/tienda/galletas-aniversarios", link_label: "Ver aniversarios" },
      { title: "Desayunos sorpresa", text: "Una mañana inolvidable, a tu medida.", image: img("letra-v-globo-rosado"), href: "/contacto", link_label: "Cotizar" },
      { title: "Regalos", text: "Cajas con galletas y alfajores listas para obsequiar.", image: img("cajas-alfajores-lazos-azul-plata"), href: "/tienda/cajas-regalo", link_label: "Ver regalos" },
      { title: "Cenas y celebraciones", text: "Postres y detalles para reuniones especiales.", image: img("dia-de-la-madre-rosas-letra"), href: "/tienda/ocasiones-especiales", link_label: "Ver ocasiones" },
      { title: "Eventos", text: "Recuerdos dulces para bodas, bautizos y grados.", image: img("letra-r-globo-estrellas"), href: "/tienda/galletas-eventos", link_label: "Ver eventos" },
    ],
  };
}

export function occasionSections(ids) {
  const img = (s) => ids[s] ?? null;
  return [
    { type: "categories", label: "Ocasiones", variant: "cards", content: occasions(img, "Elige tu ocasión", "celebra a tu manera", "Cada celebración merece un detalle. Escoge la ocasión o cuéntanos tu idea para crear algo único.") },
    { type: "whatsapp_cta", label: "Pedido personalizado", variant: "default", content: {
      eyebrow: "¿no encuentras lo que buscas?", title: "Pídelo personalizado",
      text: "Cuéntanos la ocasión, el presupuesto y la fecha, y diseñamos el detalle contigo.",
      button_label: "Cotiza por WhatsApp", message: "¡Hola! Quiero pedir un detalle personalizado en Las Galletas de Tabo.", image: img("plato-corazon") } },
  ];
}
