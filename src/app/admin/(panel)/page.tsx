import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Box, CircleDollarSign, Clock3, Package, Receipt, ShoppingCart, TrendingDown, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { Badge, Card, EmptyState, tableLabels } from "@/components/admin/ui";
import { PeriodSelect, SalesChart, StatusDonut } from "@/components/admin/dashboard/Charts";
import { requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { getMpStatus } from "@/lib/admin/mp-status";
import { mergeSettings } from "@/lib/cms/settings";
import { BUCKET_OF, dailySeries, previousPeriod, resolvePeriod, todayBogota, variation } from "@/lib/admin/dashboard";
import { ORDER_STATUS, PAYMENT_STATUS } from "@/lib/labels";
import { formatCOP, formatDateTime } from "@/lib/format";
import type { OrderStatus, PaymentStatus } from "@/lib/types";

interface Row { id: string; number: string; customer_name: string; total: number; status: OrderStatus; payment_status: PaymentStatus; created_at: string }
interface Analytics { sessions: number; orders_from_sessions: number; checkout_starts: number }

const at = (day: string, end = false) => `${day}T${end ? "23:59:59.999" : "00:00:00"}-05:00`;

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[12.5px] text-ink-muted">Sin periodo anterior para comparar</span>;
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12.5px] font-semibold ${up ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
      {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {up ? "+" : ""}{String(value).replace(".", ",")} %
    </span>
  );
}

function Kpi({ label, value, icon: Icon, delta, hint, primary, wide }: { label: string; value: string; icon: LucideIcon; delta?: number | null; hint?: string; primary?: boolean; wide?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ring-1 sm:p-5 ${primary || wide ? "col-span-2 xl:col-span-1 " : ""}${primary ? "bg-rose-deep text-white ring-rose-deep shadow-[0_14px_30px_-16px_rgba(109,61,235,0.7)]" : "bg-white ring-line shadow-[0_1px_2px_rgba(23,23,43,0.04),0_8px_24px_-18px_rgba(23,23,43,0.18)]"}`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${primary ? "bg-white/20" : "bg-blush text-rose-deep"}`}><Icon size={20} aria-hidden="true" /></span>
        <p className={`text-[13.5px] font-medium sm:text-[14px] ${primary ? "text-white/90" : "text-ink-soft"}`}>{label}</p>
      </div>
      <p className="mt-3 text-[1.45rem] font-bold leading-none tracking-tight sm:mt-4 sm:text-[1.9rem]">{value}</p>
      <div className={`mt-3 flex flex-wrap items-center gap-2 text-[13px] ${primary ? "text-white/85" : "text-ink-muted"}`}>
        {delta !== undefined ? (primary ? <span className="rounded-full bg-white/20 px-2 py-0.5 text-[12.5px] font-semibold">{delta === null ? "Sin periodo anterior" : `${delta >= 0 ? "▲ +" : "▼ "}${String(delta).replace(".", ",")} %`}</span> : <Delta value={delta} />) : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ p?: string; desde?: string; hasta?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const today = todayBogota();
  const period = resolvePeriod(sp.p, sp.desde, sp.hasta, today);
  const prev = previousPeriod(period);
  const db = await createSessionClient();

  const cols = "id, number, customer_name, total, status, payment_status, created_at";
  const [curR, prevR, recentR, prodR, soldR, custR, custNewR, custPrevR, pendingR, settingsR, sampleR, stockR, sectionsR, mp, anR] = await Promise.all([
    db.from("orders").select(cols).gte("created_at", at(period.from)).lte("created_at", at(period.to, true)).order("created_at", { ascending: false }).limit(5000),
    db.from("orders").select("total, status").gte("created_at", at(prev.from)).lte("created_at", at(prev.to, true)).limit(5000),
    db.from("orders").select(cols).order("created_at", { ascending: false }).limit(6),
    db.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("products").select("id", { count: "exact", head: true }).eq("is_active", true).eq("stock_status", "agotado"),
    db.from("customers").select("id", { count: "exact", head: true }),
    db.from("customers").select("id", { count: "exact", head: true }).gte("created_at", at(period.from)).lte("created_at", at(period.to, true)),
    db.from("customers").select("id", { count: "exact", head: true }).gte("created_at", at(prev.from)).lte("created_at", at(prev.to, true)),
    db.from("orders").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
    db.from("site_settings").select("key, value"),
    db.from("products").select("id", { count: "exact", head: true }).eq("is_sample", true),
    db.from("media").select("id", { count: "exact", head: true }).eq("is_stock", true),
    db.from("page_sections").select("type, is_enabled, content").eq("page", "home"),
    getMpStatus(user.role === "admin"),
    // Las visitas y la conversión se miden hasta hoy; solo tienen sentido cuando el periodo termina hoy.
    period.to === today ? db.rpc("dashboard_stats", { p_days: period.days }) : Promise.resolve({ data: null }),
  ]);

  const orders = (curR.data ?? []) as Row[];
  const prevOrders = (prevR.data ?? []) as { total: number; status: string }[];
  const valid = orders.filter((o) => o.status !== "cancelado");
  const sales = valid.reduce((t, o) => t + o.total, 0);
  const paid = valid.filter((o) => o.payment_status === "aprobado").reduce((t, o) => t + o.total, 0);
  const prevSales = prevOrders.filter((o) => o.status !== "cancelado").reduce((t, o) => t + o.total, 0);
  const ticket = valid.length ? Math.round(sales / valid.length) : 0;
  const settings = mergeSettings(settingsR.data ?? []);
  const an = (anR.data ?? null) as Analytics | null;
  const conversion = an && an.sessions ? `${((an.orders_from_sessions / an.sessions) * 100).toFixed(1).replace(".", ",")} %` : "—";

  const counts = { completados: 0, preparacion: 0, pendientes: 0, cancelados: 0 };
  for (const o of orders) counts[BUCKET_OF[o.status] ?? "pendientes"] += 1;
  const donut = [
    { key: "completados", label: "Completados", value: counts.completados, color: "#22c55e" },
    { key: "preparacion", label: "En preparación", value: counts.preparacion, color: "#facc15" },
    { key: "pendientes", label: "Pendientes", value: counts.pendientes, color: "#8b5cf6" },
    { key: "cancelados", label: "Cancelados", value: counts.cancelados, color: "#ef4444" },
  ];
  const series = dailySeries(orders, period.from, period.to);

  const testimonials = (sectionsR.data ?? []).find((x) => x.type === "testimonials");
  const checklist = [
    { done: mp.state === "produccion", label: "Conectar Mercado Pago (PSE)", tag: "Configuración", href: "/admin/pagos" },
    { done: !!settings.whatsapp.number, label: "Configurar el número de WhatsApp", tag: "Configuración", href: "/admin/ajustes?tab=whatsapp" },
    { done: !!settings.contact.email || !!settings.contact.phone, label: "Completar información de la tienda", tag: "Configuración", href: "/admin/ajustes?tab=contacto" },
    { done: !!settings.social.instagram, label: "Agregar la cuenta de Instagram", tag: "Configuración", href: "/admin/ajustes?tab=redes" },
    { done: !!settings.commerce.transfer_instructions, label: "Escribir los datos para transferencias", tag: "Configuración", href: "/admin/ajustes?tab=comercio" },
    { done: (sampleR.count ?? 0) === 0, label: `Reemplazar precios de prueba (${sampleR.count ?? 0} productos)`, tag: "Productos", href: "/admin/productos?muestra=1" },
    { done: (stockR.count ?? 0) === 0, label: `Actualizar fotos de productos (${stockR.count ?? 0} de stock)`, tag: "Imágenes", href: "/admin/medios?carpeta=stock" },
    { done: !!testimonials?.is_enabled && Array.isArray((testimonials.content as { items?: unknown[] }).items) && ((testimonials.content as { items: unknown[] }).items.length > 0), label: "Agregar testimonios reales", tag: "Contenido", href: "/admin/contenido/home" },
    { done: (pendingR.count ?? 0) === 0, label: `Revisar pedidos pendientes (${pendingR.count ?? 0})`, tag: "Pedidos", href: "/admin/pedidos" },
  ];
  const tasks = checklist.filter((c) => !c.done);
  const recent = (recentR.data ?? []) as Row[];
  const first = user.fullName ? user.fullName.split(" ")[0] : user.role === "admin" ? "Administrador" : "Editor";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.65rem] font-bold leading-tight sm:text-[1.9rem]">¡Hola, {first}! <span aria-hidden="true">👋</span></h1>
          <p className="mt-1 text-[15px] text-ink-muted">Aquí puedes gestionar tu tienda, productos, pedidos y clientes.</p>
        </div>
        <Suspense fallback={null}><PeriodSelect value={period.key} from={period.from} to={period.to} today={today} /></Suspense>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi primary label="Ventas totales" value={formatCOP(sales)} icon={CircleDollarSign} delta={variation(sales, prevSales)} hint={`vs. periodo anterior · pagado ${formatCOP(paid)}`} />
        <Kpi label="Pedidos" value={String(orders.length)} icon={ShoppingCart} delta={variation(orders.length, prevOrders.length)} hint={`${counts.pendientes} pendientes`} />
        <Kpi label="Productos activos" value={String(prodR.count ?? 0)} icon={Package} hint={`${soldR.count ?? 0} agotados`} />
        <Kpi wide label="Clientes" value={String(custR.count ?? 0)} icon={Users} delta={variation(custNewR.count ?? 0, custPrevR.count ?? 0)} hint={`${custNewR.count ?? 0} nuevos en el periodo`} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Pedidos pendientes" value={String(pendingR.count ?? 0)} icon={Clock3} hint="Por atender ahora" />
        <Kpi label="Ticket promedio" value={valid.length ? formatCOP(ticket) : "—"} icon={Receipt} hint="Ventas ÷ pedidos del periodo" />
        <Kpi label="Productos agotados" value={String(soldR.count ?? 0)} icon={Box} hint="Revisa tu inventario" />
        <Kpi label="Conversión de compra" value={conversion} icon={TrendingUp} hint={an ? `${an.sessions} sesiones` : "Disponible en periodos que terminan hoy"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.55fr_1fr] [&>*]:min-w-0">
        <Card title="Ventas por día"><SalesChart data={series} /></Card>
        <Card title="Estado de pedidos"><StatusDonut items={donut} /></Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.55fr_1fr] [&>*]:min-w-0">
        <Card title="Pedidos recientes" actions={<Link href="/admin/pedidos" className="inline-flex items-center gap-1 text-sm font-semibold text-rose-deep hover:underline">Ver todos <ArrowRight size={15} /></Link>}>
          {recent.length ? (
            <div className="-mx-2 overflow-x-auto">
              <table className="rtable w-full text-left text-sm md:min-w-[640px]" style={tableLabels(["Pedido", "Cliente", "Total", "Estado", "Pago", "Fecha"])}>
                <thead className="text-[12px] font-medium text-ink-muted"><tr><th className="px-2 py-2">Pedido</th><th className="px-2 py-2">Cliente</th><th className="px-2 py-2">Total</th><th className="px-2 py-2">Estado</th><th className="px-2 py-2">Pago</th><th className="px-2 py-2">Fecha</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {recent.map((o) => (
                    <tr key={o.id} className="hover:bg-surface-soft">
                      <td className="px-2 py-3"><Link href={`/admin/pedidos/${o.id}`} className="font-semibold text-ink hover:text-rose-deep">{o.number}</Link></td>
                      <td className="px-2 py-3">{o.customer_name}</td>
                      <td className="px-2 py-3 font-medium">{formatCOP(o.total)}</td>
                      <td className="px-2 py-3"><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge></td>
                      <td className="px-2 py-3"><Badge tone={PAYMENT_STATUS[o.payment_status].tone}>{PAYMENT_STATUS[o.payment_status].label}</Badge></td>
                      <td className="px-2 py-3 text-ink-muted">{formatDateTime(o.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="Todavía no hay pedidos" text="Cuando entren pedidos aparecerán aquí." />}
        </Card>

        <Card title={`Tareas pendientes (${tasks.length})`} actions={<Link href="/admin/ajustes" className="inline-flex items-center gap-1 text-sm font-semibold text-rose-deep hover:underline">Ver todas <ArrowRight size={15} /></Link>}>
          {tasks.length ? (
            <ul className="divide-y divide-line text-sm">
              {tasks.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} className="flex items-center gap-3 py-3 hover:text-rose-deep">
                    <span className="h-5 w-5 shrink-0 rounded-md border-2 border-line" aria-hidden="true" />
                    <span className="flex-1 font-medium">{c.label}</span>
                    <span className="rounded-lg bg-blush px-2.5 py-1 text-xs font-semibold text-rose-deep">{c.tag}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">Todo listo para vender. No tienes tareas pendientes.</p>}
        </Card>
      </div>
    </>
  );
}
