"use client";
import Image from "next/image";
import { useState } from "react";
import { Icon, PRODUCT_ICONS } from "@/components/ui/Icon";
import { MediaPickerModal, useMediaList } from "./MediaPicker";
import { Card, adminBtnOutline } from "./ui";
import type { ProductAddon, ProductHighlight, ProductInclude } from "@/lib/types";

export interface PageDraft {
  badge_text: string;
  badge_icon: string;
  highlights: ProductHighlight[];
  includes_title: string;
  includes: ProductInclude[];
  addons_title: string;
  addons_hint: string;
  addons: ProductAddon[];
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

/** Todo lo que se ve en la página pública del producto, editable por producto. */
export function ProductPageFields({ value, onChange }: { value: PageDraft; onChange: (patch: Partial<PageDraft>) => void }) {
  const { items: media } = useMediaList();
  const [pickFor, setPickFor] = useState<number | null>(null);
  const label = (t: string) => <span className="field-label">{t}</span>;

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
              <IconSelect label="Icono" value={h.icon} onChange={(v) => onChange({ highlights: value.highlights.map((x, j) => (j === i ? { ...x, icon: v } : x)) })} />
              <input aria-label="Texto del destacado" className="field" maxLength={80} value={h.text} placeholder="Texto" onChange={(e) => onChange({ highlights: value.highlights.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
              <div className="flex gap-1">
                <button type="button" aria-label="Subir" className={rowBtn} disabled={i === 0} onClick={() => onChange({ highlights: move(value.highlights, i, -1) })}><Icon name="arrowUp" size={16} /></button>
                <button type="button" aria-label="Bajar" className={rowBtn} disabled={i === value.highlights.length - 1} onClick={() => onChange({ highlights: move(value.highlights, i, 1) })}><Icon name="arrowDown" size={16} /></button>
                <button type="button" aria-label="Quitar" className={`${rowBtn} text-rose-700`} onClick={() => onChange({ highlights: value.highlights.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Adicionales con precio (toppings, extras)" actions={<button type="button" className={adminBtnOutline} disabled={value.addons.length >= 24} onClick={() => onChange({ addons: [...value.addons, { key: `a${Math.random().toString(36).slice(2, 8)}`, name: "", price: 0, image_id: null }] })}><Icon name="plus" size={15} /> Adicional</button>}>
        <p className="mb-4 text-sm text-ink-muted">Opciones que el cliente puede marcar y que se suman al precio (el servidor recalcula el total). Déjalo vacío si el producto no tiene adicionales.</p>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label>{label("Título del bloque")}<input className="field" value={value.addons_title} maxLength={60} onChange={(e) => onChange({ addons_title: e.target.value })} /></label>
          <label>{label("Frase de apoyo")}<input className="field" value={value.addons_hint} maxLength={100} onChange={(e) => onChange({ addons_hint: e.target.value })} /></label>
        </div>
        <div className="space-y-2">
          {value.addons.map((a, i) => {
            const m = a.image_id ? media?.find((x) => x.id === a.image_id) : null;
            return (
              <div key={a.key} className="grid items-center gap-2 rounded-xl bg-[#fcfbfa] p-2 ring-1 ring-line sm:grid-cols-[64px_1fr_130px_auto]">
                <button type="button" aria-label="Elegir imagen del adicional" onClick={() => setPickFor(i)} className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-blush text-ink-muted">
                  {m ? <Image src={m.url} alt="" fill sizes="56px" className="object-cover" /> : <Icon name="image" size={20} />}
                </button>
                <input aria-label="Nombre del adicional" className="field" maxLength={60} placeholder="Nombre (ej. Frutos rojos)" value={a.name} onChange={(e) => onChange({ addons: value.addons.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <input aria-label="Precio adicional" type="number" min={0} className="field" placeholder="Precio" value={a.price} onChange={(e) => onChange({ addons: value.addons.map((x, j) => (j === i ? { ...x, price: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x)) })} />
                <div className="flex gap-1">
                  <button type="button" aria-label="Subir" className={rowBtn} disabled={i === 0} onClick={() => onChange({ addons: move(value.addons, i, -1) })}><Icon name="arrowUp" size={16} /></button>
                  <button type="button" aria-label="Bajar" className={rowBtn} disabled={i === value.addons.length - 1} onClick={() => onChange({ addons: move(value.addons, i, 1) })}><Icon name="arrowDown" size={16} /></button>
                  <button type="button" aria-label="Quitar adicional" className={`${rowBtn} text-rose-700`} onClick={() => onChange({ addons: value.addons.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
                </div>
              </div>
            );
          })}
        </div>
        <MediaPickerModal open={pickFor !== null} folder="productos" onClose={() => setPickFor(null)} onSelect={(ids) => { if (pickFor !== null && ids[0]) onChange({ addons: value.addons.map((x, j) => (j === pickFor ? { ...x, image_id: ids[0] } : x)) }); setPickFor(null); }} />
      </Card>

      <Card title="Bloque «Incluye» e información" actions={<button type="button" className={adminBtnOutline} disabled={value.includes.length >= 8} onClick={() => onChange({ includes: [...value.includes, { icon: "check", label: "" }] })}><Icon name="plus" size={15} /> Elemento</button>}>
        <label className="mb-4 block">{label("Título del bloque")}<input className="field" value={value.includes_title} maxLength={40} onChange={(e) => onChange({ includes_title: e.target.value })} /></label>
        <div className="space-y-2">
          {value.includes.map((h, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[170px_1fr_auto]">
              <IconSelect label="Icono" value={h.icon} onChange={(v) => onChange({ includes: value.includes.map((x, j) => (j === i ? { ...x, icon: v } : x)) })} />
              <input aria-label="Texto" className="field" maxLength={40} value={h.label} placeholder="Ej. Frutas frescas" onChange={(e) => onChange({ includes: value.includes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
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
    </>
  );
}
