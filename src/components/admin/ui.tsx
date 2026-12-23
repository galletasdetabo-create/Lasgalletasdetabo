import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

export function PageHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back ? <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-rose-deep"><Icon name="arrowLeft" size={15} /> {back.label}</Link> : null}
        <h1 className="text-[1.65rem] font-bold leading-tight sm:text-[1.9rem]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[15px] text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ title, children, actions, className = "" }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(23,23,43,0.04),0_8px_24px_-18px_rgba(23,23,43,0.18)] ring-1 ring-line sm:p-6 ${className}`}>
      {title || actions ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title ? <h2 className="text-[1.05rem] font-semibold text-ink">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon: IconName }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(23,23,43,0.04),0_8px_24px_-18px_rgba(23,23,43,0.18)] ring-1 ring-line">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-ink-muted">{label}</p>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blush text-rose-deep"><Icon name={icon} size={17} /></span>
      </div>
      <p className="mt-3 text-[1.7rem] font-bold leading-none tracking-tight">{value}</p>
      {hint ? <p className="mt-2 text-[13px] text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function Badge({ children, tone = "bg-stone-100 text-stone-700 ring-stone-200" }: { children: ReactNode; tone?: string }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ${tone}`}>{children}</span>;
}

export const SampleBadge = () => <Badge tone="bg-amber-50 text-amber-800 ring-amber-200">Dato de prueba</Badge>;
export const StockPhotoBadge = () => <Badge tone="bg-sky-50 text-sky-800 ring-sky-200">Foto de stock</Badge>;

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {text ? <p className="mt-1 text-sm text-ink-muted">{text}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** Etiquetas de columna para la vista de tarjetas en móvil (se leen desde CSS con var(--h1)…). */
export function tableLabels(head: ReactNode[]): CSSProperties {
  const o: Record<string, string> = {};
  head.forEach((h, i) => { if (typeof h === "string" && h) o[`--h${i + 1}`] = JSON.stringify(h); });
  return o as CSSProperties;
}

export function Table({ head, labels, children }: { head: ReactNode[]; labels?: ReactNode[]; children: ReactNode }) {
  return (
    <div className="rtable-wrap overflow-x-auto rounded-2xl bg-white ring-1 ring-line">
      <table className="rtable w-full text-left text-sm md:min-w-[640px]" style={tableLabels(labels ?? head)}>
        <thead className="border-b border-line bg-surface-soft text-[12px] font-medium text-ink-muted">
          <tr>{head.map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export const adminBtn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gold px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gold-deep disabled:opacity-50";
export const adminBtnOutline = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink transition-colors hover:border-rose-deep hover:text-rose-deep disabled:opacity-50";
export const adminBtnDanger = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50";
