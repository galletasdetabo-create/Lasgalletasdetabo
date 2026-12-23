"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { formatCOP } from "@/lib/format";

type Day = { day: string; total: number; orders: number };

const short = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(".0", "")}M` : n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`);
const dayLabel = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(".", "");
const niceMax = (v: number) => { if (v <= 0) return 4; const p = 10 ** Math.floor(Math.log10(v)); const m = [1, 2, 2.5, 5, 10].find((x) => x * p >= v)!; return m * p; };

/** Barras de ventas (o pedidos) por día con información al pasar el cursor. Todos los valores vienen de la base de datos. */
export function SalesChart({ data }: { data: Day[] }) {
  const [mode, setMode] = useState<"ventas" | "pedidos">("ventas");
  const [hover, setHover] = useState<number | null>(null);
  const val = (d: Day) => (mode === "ventas" ? d.total : d.orders);
  const max = niceMax(Math.max(0, ...data.map(val)));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f * 100) / 100);
  const every = Math.max(1, Math.ceil(data.length / 8));
  // En móvil se muestran menos fechas para que no se encimen.
  const everyMobile = every * Math.max(1, Math.ceil(Math.min(8, Math.ceil(data.length / every)) / 3));
  const any = data.some((d) => val(d) > 0);
  return (
    <div>
      <div className="mb-3 inline-flex rounded-xl bg-surface-mist p-1 text-sm" role="tablist" aria-label="Ver por">
        {(["ventas", "pedidos"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => setMode(m)} className={`rounded-lg px-4 py-1.5 font-medium capitalize transition-colors ${mode === m ? "bg-white text-rose-deep shadow-sm" : "text-ink-muted hover:text-ink"}`}>{m}</button>
        ))}
      </div>
      {!any ? <p className="py-16 text-center text-sm text-ink-muted">Aún no hay {mode} en este periodo.</p> : (
        <div className="flex gap-2">
          <div className="flex h-56 flex-col justify-between pb-6 text-right text-[11.5px] text-ink-muted" aria-hidden="true">
            {ticks.map((t) => <span key={t}>{mode === "ventas" ? short(t) : Math.round(t)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative flex h-56 items-end gap-[3px] border-b border-line pb-0" role="img" aria-label={`Gráfico de ${mode} por día`}>
              {[0.25, 0.5, 0.75].map((f) => <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${f * 100}%` }} />)}
              {data.map((d, i) => {
                const h = Math.max(val(d) > 0 ? 3 : 0, (val(d) / max) * 100);
                const on = hover === i;
                return (
                  <div key={d.day} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${dayLabel(d.day)}: ${mode === "ventas" ? formatCOP(d.total) : d.orders + " pedidos"}`}>
                    <div className={`w-full rounded-t-md transition-colors ${on ? "bg-rose-deep" : "bg-[#cdbdfb]"}`} style={{ height: `${h}%` }} />
                    {on ? (
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-white px-3 py-2 text-center shadow-lg">
                        <p className="text-xs text-ink-muted">{new Date(d.day + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "long" })}</p>
                        <p className="text-sm font-bold">{mode === "ventas" ? formatCOP(d.total) : `${d.orders} ${d.orders === 1 ? "pedido" : "pedidos"}`}</p>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-[3px] text-[11.5px] text-ink-muted" aria-hidden="true">
              {data.map((d, i) => <span key={d.day} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{i % every === 0 ? <span className={i % everyMobile === 0 ? "" : "hidden sm:inline"}>{dayLabel(d.day)}</span> : ""}</span>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface DonutItem { key: string; label: string; value: number; color: string }

/** Anillo con el estado de los pedidos del periodo. */
export function StatusDonut({ items }: { items: DonutItem[] }) {
  const total = items.reduce((t, i) => t + i.value, 0);
  const r = 62, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label="Estado de los pedidos">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#f1f0f9" strokeWidth="20" />
          {total > 0 ? items.filter((i) => i.value > 0).map((i) => {
            const len = (i.value / total) * c;
            const el = <circle key={i.key} cx="80" cy="80" r={r} fill="none" stroke={i.color} strokeWidth="20" strokeDasharray={`${Math.max(0, len - (items.filter((x) => x.value > 0).length > 1 ? 2 : 0))} ${c}`} strokeDashoffset={-acc} />;
            acc += len;
            return el;
          }) : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-3xl font-bold leading-none">{total}</span><span className="mt-1 text-xs text-ink-muted">Pedidos</span></div>
      </div>
      <ul className="min-w-[180px] flex-1 space-y-2.5 text-sm">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-2.5">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: i.color }} aria-hidden="true" />
            <span className="flex-1">{i.label}</span>
            <span className="font-semibold">{i.value}</span>
            <span className="w-14 text-right text-xs text-ink-muted">({total ? ((i.value / total) * 100).toFixed(1).replace(".", ",") : "0"}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Selector de periodo: actualiza la dirección (?p=…) y el panel se recalcula con datos reales. */
export function PeriodSelect({ value, from, to, today }: { value: string; from: string; to: string; today: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [custom, setCustom] = useState({ desde: sp.get("desde") ?? from, hasta: sp.get("hasta") ?? to });
  const go = (p: string, extra?: Record<string, string>) => {
    const q = new URLSearchParams({ p, ...extra });
    router.push(`/admin?${q.toString()}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative">
        <span className="sr-only">Periodo</span>
        <CalendarDays size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <select value={value} onChange={(e) => (e.target.value === "personalizado" ? go("personalizado", custom) : go(e.target.value))} className="h-11 appearance-none rounded-xl border border-line bg-white pl-10 pr-9 text-sm font-medium outline-none focus:border-rose-deep focus:ring-4 focus:ring-[rgba(109,61,235,0.12)]">
          <option value="hoy">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="personalizado">Personalizado</option>
        </select>
      </label>
      {value === "personalizado" ? (
        <>
          <input type="date" aria-label="Desde" value={custom.desde} max={today} onChange={(e) => setCustom({ ...custom, desde: e.target.value })} className="field !min-h-11 !w-auto" />
          <input type="date" aria-label="Hasta" value={custom.hasta} max={today} onChange={(e) => setCustom({ ...custom, hasta: e.target.value })} className="field !min-h-11 !w-auto" />
          <button type="button" className="inline-flex h-11 items-center rounded-xl bg-gold px-4 text-sm font-semibold text-white hover:bg-gold-deep" onClick={() => custom.desde && custom.hasta && go("personalizado", custom)}>Aplicar</button>
        </>
      ) : null}
    </div>
  );
}
