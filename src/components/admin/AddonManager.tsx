"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { archiveAddonAction, saveAddonAction, setAddonAvailableAction } from "@/app/admin/(panel)/adicionales/actions";
import { formatCOP } from "@/lib/format";
import type { AddonRow } from "@/lib/types";
import { MediaField } from "./MediaPicker";
import { NumberInput } from "./NumberInput";
import { Badge, Card, EmptyState, adminBtn, adminBtnOutline } from "./ui";

const SUGGESTED = ["Flores", "Globos", "Regalos", "Decoración", "Personalización", "Otros complementos"];
const empty = { name: "", description: "", price: 0, image_id: null as string | null, category: "Otros complementos", is_active: true };
const dateFmt = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });

export function AddonManager({ addons, images }: { addons: AddonRow[]; images: Record<string, string> }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const visible = addons.filter((a) => !a.is_archived);
  const archived = addons.filter((a) => a.is_archived);
  const categories = useMemo(() => [...new Set([...SUGGESTED, ...addons.map((a) => a.category)])], [addons]);
  const groups = useMemo(() => {
    const m = new Map<string, AddonRow[]>();
    for (const a of visible) m.set(a.category, [...(m.get(a.category) ?? []), a]);
    return [...m.entries()];
  }, [visible]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "No se pudo completar la acción.");
      router.refresh();
    });

  const card = (a: AddonRow, isArchived = false) => (
    <li key={a.id} className="rounded-2xl bg-white ring-1 ring-line">
      <div className="flex gap-3 p-3">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-mist ring-1 ring-line">
          {a.image_id && images[a.image_id] ? <Image src={images[a.image_id]} alt="" fill sizes="80px" className="object-cover" /> : <span className="flex h-full items-center justify-center font-serif text-2xl text-ink-muted">{a.name.charAt(0).toUpperCase()}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{a.name}</p>
          <p className="text-sm">{formatCOP(a.price)} <span className="text-ink-muted">por unidad</span></p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {isArchived ? <Badge>Archivado</Badge> : a.is_active ? <Badge tone="bg-emerald-50 text-emerald-800 ring-emerald-200">Disponible</Badge> : <Badge tone="bg-amber-50 text-amber-800 ring-amber-200">No disponible</Badge>}
            <span className="text-xs text-ink-muted">Creado el {dateFmt(a.created_at)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
        {isArchived ? (
          <button type="button" className={adminBtnOutline} disabled={pending} onClick={() => run(() => archiveAddonAction(a.id, false))}>Restaurar</button>
        ) : (
          <>
            <button type="button" className={adminBtnOutline} onClick={() => setEditing(editing === a.id ? null : a.id)}>{editing === a.id ? "Cerrar" : "Editar"}</button>
            <button type="button" className={adminBtnOutline} disabled={pending} onClick={() => run(() => setAddonAvailableAction(a.id, !a.is_active))}>{a.is_active ? "Desactivar" : "Activar"}</button>
            <button type="button" className="ml-auto text-sm text-rose-700 underline" disabled={pending} onClick={() => { if (confirm(`¿Archivar «${a.name}»? Dejará de mostrarse en la tienda, pero los pedidos anteriores conservan su información.`)) run(() => archiveAddonAction(a.id, true)); }}>Archivar adicional</button>
          </>
        )}
      </div>
      {editing === a.id ? <div className="border-t border-line p-4"><AddonForm id={a.id} categories={categories} initial={{ name: a.name, description: a.description, price: a.price, image_id: a.image_id, category: a.category, is_active: a.is_active }} onDone={() => { setEditing(null); router.refresh(); }} /></div> : null}
    </li>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Los adicionales <b>disponibles</b> aparecen automáticamente en todos los productos, sin tener que editar ninguno.</p>
        {editing !== "new" ? <button type="button" className={adminBtn} onClick={() => setEditing("new")}>+ Agregar adicional</button> : null}
      </div>
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-800" role="alert">{error}</p> : null}
      {editing === "new" ? <Card title="Nuevo adicional"><AddonForm categories={categories} initial={empty} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} /></Card> : null}

      {!visible.length && editing !== "new" ? <EmptyState title="Aún no tienes adicionales" text="Agrega el primero: aparecerá en todos tus productos." action={<button type="button" className={adminBtn} onClick={() => setEditing("new")}>+ Agregar adicional</button>} /> : null}

      {groups.map(([cat, items]) => (
        <section key={cat}>
          <h2 className="mb-2 font-serif text-lg">{cat} <span className="font-sans text-sm font-normal text-ink-muted">({items.length})</span></h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map((a) => card(a))}</ul>
        </section>
      ))}

      {archived.length ? (
        <div>
          <button type="button" className="text-sm underline" onClick={() => setShowArchived((v) => !v)}>{showArchived ? "Ocultar" : "Ver"} adicionales archivados ({archived.length})</button>
          {showArchived ? <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{archived.map((a) => card(a, true))}</ul> : null}
        </div>
      ) : null}
    </div>
  );
}

function AddonForm({ initial, id, categories, onDone, onCancel }: { initial: typeof empty; id?: string; categories: string[]; onDone: () => void; onCancel?: () => void }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label><span className="field-label">Nombre del adicional</span><input className="field" value={v.name} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Ej. Globos en helio" /></label>
      <label><span className="field-label">Precio por unidad ($)</span><NumberInput className="field" min={0} step={100} inputMode="numeric" value={v.price} onChange={(e) => setV({ ...v, price: Number(e.target.value) || 0 })} /></label>
      <label className="sm:col-span-2"><span className="field-label">Descripción (opcional)</span><input className="field" maxLength={300} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="Ej. Globo de 12 pulgadas con helio" /></label>
      <label>
        <span className="field-label">Categoría</span>
        <input className="field" list="addon-categories" value={v.category} maxLength={40} onChange={(e) => setV({ ...v, category: e.target.value })} />
        <datalist id="addon-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <span className="mt-1 block text-xs text-ink-muted">Solo sirve para ordenar los adicionales. Todos aparecen en todos los productos.</span>
      </label>
      <MediaField label="Fotografía" value={v.image_id} onChange={(image_id) => setV({ ...v, image_id })} folder="adicionales" />
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} className="accent-[var(--brand-chocolate)]" /> Disponible para los clientes</label>
      {err ? <p className="text-sm text-rose-700 sm:col-span-2" role="alert">{err}</p> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="button" className={adminBtn} disabled={pending} onClick={() => start(async () => {
          const r = await saveAddonAction({ id, ...v });
          if (!r.ok) return setErr(r.error ?? "No se pudo guardar.");
          onDone();
        })}>{pending ? "Guardando…" : "Guardar cambios"}</button>
        {onCancel ? <button type="button" className={adminBtnOutline} onClick={onCancel}>Cancelar</button> : null}
      </div>
    </div>
  );
}
