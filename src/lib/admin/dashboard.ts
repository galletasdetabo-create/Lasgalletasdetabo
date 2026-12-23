/** Utilidades del panel de inicio: periodos (en hora de Colombia), variaciones y agrupaciones. Todo es puro y se prueba aparte. */

export type PeriodKey = "hoy" | "7" | "30" | "90" | "personalizado";
export interface Period { key: PeriodKey; from: string; to: string; days: number; label: string }

const TZ = "America/Bogota";
const DAY_MS = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const todayBogota = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
export const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS);

export const PERIOD_LABEL: Record<PeriodKey, string> = { hoy: "Hoy", "7": "Últimos 7 días", "30": "Últimos 30 días", "90": "Últimos 90 días", personalizado: "Personalizado" };

/** Interpreta ?p=…&desde=…&hasta=…; cualquier valor inválido vuelve a «Últimos 30 días». */
export function resolvePeriod(p: string | undefined, desde: string | undefined, hasta: string | undefined, today = todayBogota()): Period {
  if (p === "personalizado" && desde && hasta && ISO.test(desde) && ISO.test(hasta)) {
    let from = desde, to = hasta;
    if (from > to) [from, to] = [to, from];
    if (to > today) to = today;
    if (from > to) from = to;
    if (diffDays(from, to) > 365) from = addDays(to, -365);
    return { key: "personalizado", from, to, days: diffDays(from, to) + 1, label: `${from} – ${to}` };
  }
  const key: PeriodKey = p === "hoy" || p === "7" || p === "90" ? p : "30";
  const days = key === "hoy" ? 1 : Number(key);
  return { key, from: addDays(today, -(days - 1)), to: today, days, label: PERIOD_LABEL[key] };
}

/** Periodo inmediatamente anterior, de la misma duración. */
export const previousPeriod = (p: Period): { from: string; to: string } => ({ from: addDays(p.from, -p.days), to: addDays(p.from, -1) });

/** Variación porcentual; null si no hay base comparable (periodo anterior en cero). */
export const variation = (cur: number, prev: number): number | null => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

export type Bucket = "completados" | "preparacion" | "pendientes" | "cancelados";
export const BUCKET_OF: Record<string, Bucket> = { entregado: "completados", confirmado: "preparacion", en_preparacion: "preparacion", listo: "preparacion", enviado: "preparacion", pendiente: "pendientes", cancelado: "cancelados" };

/** Serie diaria completa (incluye los días sin ventas en cero) para el gráfico. */
export function dailySeries(orders: { created_at: string; total: number; status: string }[], from: string, to: string) {
  const map = new Map<string, { total: number; orders: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) map.set(d, { total: 0, orders: 0 });
  for (const o of orders) {
    const slot = map.get(dayOf(o.created_at));
    if (!slot) continue;
    slot.orders += 1;
    if (o.status !== "cancelado") slot.total += o.total;
  }
  return [...map.entries()].map(([day, v]) => ({ day, ...v }));
}
