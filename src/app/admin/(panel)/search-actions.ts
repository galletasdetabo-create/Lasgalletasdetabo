"use server";
import { requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";

export interface SearchHit { kind: "pedido" | "producto" | "cliente"; id: string; title: string; subtitle: string; href: string }

/** Búsqueda global del CRM sobre pedidos, productos y clientes reales (respeta los permisos del equipo). */
export async function globalSearchAction(raw: string): Promise<SearchHit[]> {
  await requireStaff();
  // Se eliminan los caracteres que tienen significado en los filtros de PostgREST.
  const q = String(raw ?? "").replace(/[%_,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (q.length < 2) return [];
  const db = await createSessionClient();
  const like = `%${q}%`;
  const [orders, products, customers] = await Promise.all([
    db.from("orders").select("id, number, customer_name, total").or(`number.ilike.${like},customer_name.ilike.${like},customer_email.ilike.${like}`).order("created_at", { ascending: false }).limit(5),
    db.from("products").select("id, name, slug").ilike("name", like).limit(5),
    db.from("customers").select("id, full_name, email").or(`full_name.ilike.${like},email.ilike.${like},phone.ilike.${like}`).limit(5),
  ]);
  return [
    ...(orders.data ?? []).map((o): SearchHit => ({ kind: "pedido", id: o.id, title: o.number, subtitle: o.customer_name, href: `/admin/pedidos/${o.id}` })),
    ...(products.data ?? []).map((p): SearchHit => ({ kind: "producto", id: p.id, title: p.name, subtitle: "Producto", href: `/admin/productos/${p.id}` })),
    ...(customers.data ?? []).map((c): SearchHit => ({ kind: "cliente", id: c.id, title: c.full_name, subtitle: c.email, href: `/admin/clientes/${c.id}` })),
  ];
}
