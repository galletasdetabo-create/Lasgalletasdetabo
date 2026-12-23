"use client";
import { NumberInput } from "./NumberInput";
import Image from "next/image";
import { useState } from "react";
import { Icon, PRODUCT_ICONS } from "@/components/ui/Icon";
import { MediaPickerModal, useMediaList } from "./MediaPicker";
import { Card, adminBtnOutline } from "./ui";
import type { ProductHighlight, ProductInclude, ProductOptionGroup } from "@/lib/types";

export interface PageDraft {
  badge_text: string;
  badge_icon: string;
  highlights: ProductHighlight[];
  includes_title: string;
  includes: ProductInclude[];
  option_groups: ProductOptionGroup[];
  info_text: string;
}

function IconSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      {PRODUCT_ICONS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
    </select>
  );
}

const rowBtn = "flex h-9 w-9 items-center justify-center rounded-full hover:bg-cream disabled:opacity-30";
const move = <T,>(a: T[], i: number, d: number) => { const b = [...a]; [b[i], b[i + d]] = [b[i + d], b[i]]; return b; };
const rid = () => Math.random().toString(36).slice(2, 8);
const upd = <T,>(a: T[], i: number, patch: Partial<T>) => a.map((x, j) => (j === i ? { ...x, ...patch } : x));

function Thumb({ id, onPick }: { id: string | null | undefined; onPick: () => void }) {
  const { items: media } = useMediaList();
  const m = id ? media?.find((x) => x.id === id) : null;
  return (
    <button type="button" aria-label="Elegir imagen" onClick={onPick} className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blush text-ink-muted">
      {m ? <Image src={m.url} alt="" fill sizes="56px" className="object-cover" /> : <Icon name="image" size={20} />}
    </button>
  );
}

/** Todo lo que se ve en la página pública del producto, editable por producto. */
export function ProductPageFields({ value, onChange }: { value: PageDraft; onChange: (patch: Partial<PageDraft>) => void }) {
  // Selector de imagen compartido: qué elemento está eligiendo foto.
  const [pick, setPick] = useState<{ kind: "include"; i: number } | { kind: "option"; g: number; o: number } | null>(null);
  const label = (t: string) => <span className="field-label">{t}</span>;
  const groups = value.option_groups;
  const setGroup = (g: number, patch: Partial<ProductOptionGroup>) => onChange({ option_groups: upd(groups, g, patch) });

  return (
    <>
      <Card title="Encabezado de la página del producto">
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <label>{label("Etiqueta sobre el título")}<input className="field" value={value.badge_text} maxLength={60} placeholder="Ej. Desayuno Sorpresa (vacío = nombre de la categoría)" onChange={(e) => onChange({ badge_text: e.target.value })} /></label>
          <label>{label("Icono de la etiqueta")}<IconSelect label="Icono de la etiqueta" value={value.badge_icon} onChange={(v) => onChange({ badge_icon: v })} /></label>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <p className="field-label !mb-0">Destacados bajo el precio (máximo 4)</p>
          <button type="button" className={adminBtnOutline} disabled={value.highlights.length >= 4} onClick={() => onChange({ highlights: [...value.highlights, { icon: "clock", text: "" }] })}><Icon name="plus" size={15} /> Destacado</button>
        </div>
        <p className="mb-3 mt-1 text-sm text-ink-muted">Cajitas con icono, por ejemplo «Preparación 3 – 5 días» o «Ideal para sorprender». Si no agregas ninguna, se muestra el tiempo de preparación del producto.</p>
        <div className="space-y-2">
          {value.highlights.map((h, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[170px_1fr_auto]">
              <IconSelect label="Icono" value={h.icon} onChange={(v) => onChange({ highlights: upd(value.highlights, i, { icon: v }) })} />
              <input aria-label="Texto del destacado" className="field" maxLength={80} value={h.text} placeholder="Texto" onChange={(e) => onChange({ highlights: upd(value.highlights, i, { text: e.target.value }) })} />
              <div className="flex gap-1">
                <button type="button" aria-label="Subir" className={rowBtn} disabled={i === 0} onClick={() => onChange({ highlights: move(value.highlights, i, -1) })}><Icon name="arrowUp" size={16} /></button>
                <button type="button" aria-label="Bajar" className={rowBtn} disabled={i === value.highlights.length - 1} onClick={() => onChange({ highlights: move(value.highlights, i, 1) })}><Icon name="arrowDown" size={16} /></button>
                <button type="button" aria-label="Quitar" className={`${rowBtn} text-rose-700`} onClick={() => onChange({ highlights: value.highlights.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Opciones propias de este producto (sabor, cobertura, presentación…)" actions={<button type="button" className={adminBtnOutline} disabled={groups.length >= 10} onClick={() => onChange({ option_groups: [...groups, { key: `g${rid()}`, name: "Nuevo grupo", description: "", type: "multiple", required: false, min: 0, max: 0, active: true, options: [] }] })}><Icon name="plus" size={15} /> Grupo</button>}>
        <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200"><b>Los adicionales (globos, flores, toppings…) ya no se configuran aquí.</b> Se crean una sola vez en <a className="underline" href="/admin/adicionales">Adicionales para tus productos</a> y aparecen automáticamente en todos los productos. Usa esta sección solo para elecciones propias de este producto.</p>
        <p className="mb-4 text-sm text-ink-muted">Cada grupo es un bloque de la ficha: por ejemplo «Agrega toppings» (selección múltiple, con precio) o «Sabor» (selección única, obligatorio). Cada opción puede tener imagen y precio adicional; el servidor valida mínimos, máximos y recalcula el total. Los textos libres (dedicatoria, dirección…) se crean en «Campos de personalización».</p>
        <div className="space-y-5">
          {groups.map((g, gi) => (
            <div key={g.key} className="rounded-2xl bg-surface-soft p-3 ring-1 ring-line">
              <div className="grid gap-2 sm:grid-cols-[1.3fr_150px_auto]">
                <input aria-label="Nombre del grupo" className="field" maxLength={60} value={g.name} placeholder="Nombre del grupo" onChange={(e) => setGroup(gi, { name: e.target.value })} />
                <select aria-label="Tipo de selección" className="field" value={g.type} onChange={(e) => setGroup(gi, { type: e.target.value as "single" | "multiple" })}>
                  <option value="multiple">Selección múltiple</option>
                  <option value="single">Selección única</option>
                </select>
                <div className="flex gap-1">
                  <button type="button" aria-label="Subir grupo" className={rowBtn} disabled={gi === 0} onClick={() => onChange({ option_groups: move(groups, gi, -1) })}><Icon name="arrowUp" size={16} /></button>
                  <button type="button" aria-label="Bajar grupo" className={rowBtn} disabled={gi === groups.length - 1} onClick={() => onChange({ option_groups: move(groups, gi, 1) })}><Icon name="arrowDown" size={16} /></button>
                  <button type="button" aria-label="Eliminar grupo" className={`${rowBtn} text-rose-700`} onClick={() => onChange({ option_groups: groups.filter((_, j) => j !== gi) })}><Icon name="trash" size={16} /></button>
                </div>
              </div>
              <input aria-label="Frase de apoyo del grupo" className="field mt-2" maxLength={120} value={g.description} placeholder="Frase de apoyo (opcional), ej. Personaliza y hazlo aún más especial" onChange={(e) => setGroup(gi, { description: e.target.value })} />
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={g.required} onChange={(e) => setGroup(gi, { required: e.target.checked })} className="accent-[var(--brand-chocolate)]" /> Obligatorio</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={g.active} onChange={(e) => setGroup(gi, { active: e.target.checked })} className="accent-[var(--brand-chocolate)]" /> Visible</label>
                {g.type === "multiple" ? (
                  <>
                    <label className="flex items-center gap-2">Mínimo <NumberInput min={0} max={20} className="field !min-h-9 !w-16" value={g.min} onChange={(e) => setGroup(gi, { min: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>
                    <label className="flex items-center gap-2">Máximo <NumberInput min={0} max={20} className="field !min-h-9 !w-16" value={g.max} onChange={(e) => setGroup(gi, { max: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /><span className="text-xs text-ink-muted">(0 = sin límite)</span></label>
                  </>
                ) : null}
              </div>
              <div className="mt-3 space-y-2">
                {g.options.map((o, oi) => (
                  <div key={o.key} className="grid items-center gap-2 sm:grid-cols-[64px_1fr_120px_auto_auto]">
                    <Thumb id={o.image_id} onPick={() => setPick({ kind: "option", g: gi, o: oi })} />
                    <input aria-label="Nombre de la opción" className="field" maxLength={60} placeholder="Nombre (ej. Frutos rojos)" value={o.name} onChange={(e) => setGroup(gi, { options: upd(g.options, oi, { name: e.target.value }) })} />
                    <NumberInput aria-label="Precio adicional" min={0} className="field" placeholder="Precio +" value={o.price} onChange={(e) => setGroup(gi, { options: upd(g.options, oi, { price: Math.max(0, Math.round(Number(e.target.value) || 0)) }) })} />
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={o.active !== false} onChange={(e) => setGroup(gi, { options: upd(g.options, oi, { active: e.target.checked }) })} className="accent-[var(--brand-chocolate)]" /> Activa</label>
                    <div className="flex gap-1">
                      <button type="button" aria-label="Subir" className={rowBtn} disabled={oi === 0} onClick={() => setGroup(gi, { options: move(g.options, oi, -1) })}><Icon name="arrowUp" size={16} /></button>
                      <button type="button" aria-label="Bajar" className={rowBtn} disabled={oi === g.options.length - 1} onClick={() => setGroup(gi, { options: move(g.options, oi, 1) })}><Icon name="arrowDown" size={16} /></button>
                      <button type="button" aria-label="Quitar opción" className={`${rowBtn} text-rose-700`} onClick={() => setGroup(gi, { options: g.options.filter((_, j) => j !== oi) })}><Icon name="trash" size={16} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <button type="button" className={`${adminBtnOutline} mt-3`} disabled={g.options.length >= 30} onClick={() => setGroup(gi, { options: [...g.options, { key: `o${rid()}`, name: "", price: 0, image_id: null, active: true }] })}><Icon name="plus" size={15} /> Opción</button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Bloque «Incluye» e información" actions={<button type="button" className={adminBtnOutline} disabled={value.includes.length >= 8} onClick={() => onChange({ includes: [...value.includes, { icon: "check", label: "", image_id: null, visible: true }] })}><Icon name="plus" size={15} /> Elemento</button>}>
        <label className="mb-4 block">{label("Título del bloque")}<input className="field" value={value.includes_title} maxLength={40} onChange={(e) => onChange({ includes_title: e.target.value })} /></label>
        <p className="mb-3 text-sm text-ink-muted">Lo que cubre el precio base. Cada elemento puede llevar un icono o una imagen propia.</p>
        <div className="space-y-2">
          {value.includes.map((h, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[64px_150px_1fr_auto_auto]">
              <Thumb id={h.image_id} onPick={() => setPick({ kind: "include", i })} />
              <IconSelect label="Icono (si no hay imagen)" value={h.icon} onChange={(v) => onChange({ includes: upd(value.includes, i, { icon: v }) })} />
              <input aria-label="Texto" className="field" maxLength={40} value={h.label} placeholder="Ej. Frutas frescas" onChange={(e) => onChange({ includes: upd(value.includes, i, { label: e.target.value }) })} />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={h.visible !== false} onChange={(e) => onChange({ includes: upd(value.includes, i, { visible: e.target.checked }) })} className="accent-[var(--brand-chocolate)]" /> Visible</label>
              <div className="flex gap-1">
                <button type="button" aria-label="Subir" className={rowBtn} disabled={i === 0} onClick={() => onChange({ includes: move(value.includes, i, -1) })}><Icon name="arrowUp" size={16} /></button>
                <button type="button" aria-label="Bajar" className={rowBtn} disabled={i === value.includes.length - 1} onClick={() => onChange({ includes: move(value.includes, i, 1) })}><Icon name="arrowDown" size={16} /></button>
                <button type="button" aria-label="Quitar" className={`${rowBtn} text-rose-700`} onClick={() => onChange({ includes: value.includes.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
              </div>
            </div>
          ))}
        </div>
        <label className="mt-5 block">{label("Texto de la pestaña «Información»")}<textarea className="field" rows={4} maxLength={2000} value={value.info_text} onChange={(e) => onChange({ info_text: e.target.value })} placeholder="Cuidados, entrega, alérgenos… Si lo dejas vacío se muestran disponibilidad, pedido mínimo y preparación." /></label>
      </Card>

      <MediaPickerModal
        open={pick !== null}
        folder="productos"
        onClose={() => setPick(null)}
        onSelect={(ids) => {
          const id = ids[0];
          if (pick && id) {
            if (pick.kind === "include") onChange({ includes: upd(value.includes, pick.i, { image_id: id }) });
            else setGroup(pick.g, { options: upd(groups[pick.g].options, pick.o, { image_id: id }) });
          }
          setPick(null);
        }}
      />
    </>
  );
}
