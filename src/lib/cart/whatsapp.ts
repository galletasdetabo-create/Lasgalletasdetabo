import type { CartItem } from "./store";
import { formatCOP } from "@/lib/format";

/** Arma el enlace de WhatsApp con el resumen del carrito, a partir del enlace base del comercio (wa.me/número). */
export function orderWhatsAppUrl(base: string, items: CartItem[], total: number, brand = "Las Galletas de Tabo") {
  const url = new URL(base);
  const lines: string[] = [`¡Hola! Quiero hacer este pedido en ${brand}:`, ""];
  items.forEach((it, i) => {
    lines.push(`${i + 1}. ${it.name}${it.variantName ? ` (${it.variantName})` : ""} × ${it.quantity} — ${formatCOP(it.unitPrice * it.quantity)}`);
    for (const d of it.details) lines.push(`   • ${d.label}: ${d.value}`);
  });
  lines.push("", `Total estimado: ${formatCOP(total)}`, "", "¿Me confirmas disponibilidad, entrega y forma de pago? ¡Gracias!");
  url.searchParams.set("text", lines.join("\n"));
  return url.toString();
}
