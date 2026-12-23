"use client";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { Icon, iconOr } from "@/components/ui/Icon";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { cart, type CartDetail } from "@/lib/cart/store";
import { track } from "@/lib/analytics";
import { bogotaDate, formatCOP } from "@/lib/format";
import { MAX_ADDON_QTY, addonLabel, addonsTotal as addonsSum, clampQty, expandKeys, groupByCategory } from "@/lib/addons";
import type { Addon, CustomizationField, Product } from "@/lib/types";

type Values = Record<string, string>;
const noopSubscribe = () => () => {};

export function ProductForm({ product, addons = [] }: { product: Product; addons?: Addon[] }) {
  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const groups = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const v of variants) for (const [k, val] of Object.entries(v.options)) {
      const arr = map.get(k) ?? [];
      if (!arr.includes(val)) arr.push(val);
      map.set(k, arr);
    }
    return [...map.entries()];
  }, [variants]);
  const useOptions = groups.length > 0 && variants.every((v) => Object.keys(v.options).length === groups.length);

  const [options, setOptions] = useState<Values>(() => (variants[0] ? { ...variants[0].options } : {}));
  const [variantId, setVariantId] = useState<string | null>(variants[0]?.id ?? null);
  const [qty, setQty] = useState(product.min_quantity);
  const [values, setValues] = useState<Values>({});
  const [extra, setExtra] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [qtys, setQtys] = useState<Record<string, number>>({}); // unidades por adicional (1 por defecto)
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [upload, setUpload] = useState<{ path: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [added, setAdded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const variant = useOptions
    ? variants.find((v) => Object.entries(options).every(([k, val]) => v.options[k] === val)) ?? null
    : variants.find((v) => v.id === variantId) ?? null;
  const baseUnit = variant?.price ?? product.price;
  const optGroups = (product.option_groups ?? []).filter((g) => g.active !== false && g.options.some((o) => o.active !== false));
  const chosenOptions = optGroups.flatMap((g) => g.options.filter((o) => picked.includes(o.key)));
  const qtyOf = (key: string) => Math.min(MAX_ADDON_QTY, Math.max(1, qtys[key] ?? 1));
  // Adicionales del catálogo general: cantidad 0 por defecto; con «+» se suman unidades y con «−» se restan.
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const chosenAddons = addons.filter((a) => clampQty(addonQty[a.key]) > 0);
  const setAddon = (key: string, n: number) => setAddonQty((q) => ({ ...q, [key]: clampQty(n) }));
  const addonsTotal = chosenOptions.reduce((t, o) => t + o.price * qtyOf(o.key), 0) + addonsSum(addonQty, addons);
  const unitPrice = baseUnit + addonsTotal;
  const compare = variant ? variant.compare_at_price : product.compare_at_price;
  const soldOut = product.stock_status === "agotado";
  // La fecha mínima se calcula en el navegador (no durante el prerender).
  const minDate = useSyncExternalStore(noopSubscribe, () => bogotaDate(product.prep_days_min), () => "");
  const fields = product.customization_fields;

  const available = (key: string, val: string) =>
    variants.some((v) => v.options[key] === val && Object.entries(options).every(([k, o]) => k === key || v.options[k] === o));

  async function onFile(field: CustomizationField, file: File | undefined) {
    if (!file) return;
    setErrors((e) => ({ ...e, [field.key]: "" }));
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setErrors((e) => ({ ...e, [field.key]: "Usa una imagen JPG, PNG o WebP." }));
    if (file.size > 5 * 1024 * 1024) return setErrors((e) => ({ ...e, [field.key]: "La imagen debe pesar menos de 5 MB." }));
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/referencia", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo subir la imagen.");
      setUpload({ path: json.path, name: file.name });
    } catch (e) {
      setErrors((x) => ({ ...x, [field.key]: (e as Error).message }));
    } finally {
      setUploading(false);
    }
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    for (const g of optGroups) {
      const n = g.options.filter((o) => picked.includes(o.key)).length;
      const min = g.required ? Math.max(1, g.min || 1) : g.min || 0;
      if (n < min) errs[`grupo_${g.key}`] = min === 1 ? "Elige una opción." : `Elige al menos ${min}.`;
    }
    if (variants.length && !variant) errs.__variant = "Elige una opción disponible.";
    for (const f of fields) {
      if (f.type === "image") continue;
      const v = (values[f.key] ?? "").trim();
      if (f.required && !v) errs[f.key] = "Este campo es obligatorio.";
      else if (v && f.maxLength && v.length > f.maxLength) errs[f.key] = `Máximo ${f.maxLength} caracteres.`;
      else if (v && f.type === "date" && minDate && v < minDate) errs[f.key] = `La fecha más cercana posible es ${minDate}.`;
      else if (v && f.type === "number" && (Number(v) < (f.min ?? -Infinity) || Number(v) > (f.max ?? Infinity))) errs[f.key] = "Valor fuera de rango.";
      else if (v && f.type === "select" && f.options && !f.options.includes(v)) errs[f.key] = "Elige una opción de la lista.";
    }
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return !first;
  }

  function addToCart(e: React.FormEvent) {
    e.preventDefault();
    if (soldOut || !validate()) return;
    const customization: Values = {};
    const details: CartDetail[] = [];
    for (const f of fields) {
      if (f.type === "image") continue;
      const v = (values[f.key] ?? "").trim();
      if (!v) continue;
      customization[f.key] = v;
      details.push({ key: f.key, label: f.label, value: v });
    }
    const chosen = chosenOptions;
    for (const g of optGroups) {
      const names = g.options.filter((o) => picked.includes(o.key)).map((o) => (g.type === "multiple" && qtyOf(o.key) > 1 ? `${o.name} ×${qtyOf(o.key)}` : o.name));
      if (names.length) details.push({ key: `grupo_${g.key}`, label: g.name, value: names.join(", ") });
    }
    if (chosenAddons.length) details.push({ key: "adicionales", label: "Adicionales", value: chosenAddons.map((a) => addonLabel(a.name, clampQty(addonQty[a.key]))).join(", ") });
    if (extra.trim()) {
      customization.adicional = extra.trim().slice(0, 600);
      details.push({ key: "adicional", label: "Adicional / cotizar aparte", value: extra.trim().slice(0, 600) });
    }
    if (upload) details.push({ key: "referencia", label: "Imagen de referencia", value: upload.name });
    const dateField = fields.find((f) => f.type === "date");
    cart.add({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.images?.[0]?.url ?? null,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      unitPrice,
      quantity: qty,
      minQuantity: product.min_quantity,
      maxQuantity: product.max_quantity,
      quantityStep: product.quantity_step,
      quantityLabel: product.quantity_label,
      customization,
      addons: [...chosen.flatMap((a) => Array<string>(qtyOf(a.key)).fill(a.key)), ...expandKeys(addonQty, addons)],
      details,
      referenceImagePath: upload?.path ?? null,
      referenceImageName: upload?.name ?? null,
      neededBy: dateField ? customization[dateField.key] ?? null : null,
    });
    track("add_to_cart", { productId: product.id });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2400);
  }

  const toggle = (g: (typeof optGroups)[number], key: string) => {
    setErrors((x) => ({ ...x, [`grupo_${g.key}`]: "" }));
    setPicked((cur) => {
      if (cur.includes(key)) {
        setQtys((q) => { const { [key]: _drop, ...rest } = q; return rest; });
        return cur.filter((k) => k !== key);
      }
      const inGroup = g.options.map((o) => o.key);
      if (g.type === "single") return [...cur.filter((k) => !inGroup.includes(k)), key];
      const n = cur.filter((k) => inGroup.includes(k)).length;
      if (g.max > 0 && n >= g.max) return cur;
      return [...cur, key];
    });
  };
  const set = (k: string, v: string) => {
    setValues((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };

  const chip = (selected: boolean, ok = true) =>
    `min-h-10 rounded-full border px-4 font-sans text-[13.5px] font-semibold transition-colors duration-200 ${selected ? "border-gold bg-gold text-white" : ok ? "border-blush bg-white text-chocolate hover:border-gold" : "border-dashed border-blush bg-white text-ink-muted"}`;

  const lead = (f: CustomizationField): "gift" | "pin" | "pencil" | null =>
    f.type === "select" ? "gift" : f.type === "text" && /direcc|address/i.test(f.key + f.label) ? "pin" : f.type === "textarea" ? "pencil" : null;
  // Primera vista compacta: campos obligatorios + la primera observación; el resto va en «Más personalización».
  const firstOptional = fields.find((f) => !f.required && f.type !== "image");
  const mainFields = fields.filter((f) => f.required || f === firstOptional);
  const moreFields = fields.filter((f) => !mainFields.includes(f));
  const renderField = (f: CustomizationField) => {
            const id = `f-${f.key}`;
            const err = errors[f.key];
            const describedBy = [f.help ? `${id}-help` : "", err ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
            const common = { id, "data-field": f.key, "aria-invalid": err ? true : undefined, "aria-describedby": describedBy, className: `field ${lead(f) ? "!pl-10" : ""}` } as const;
            return (
              <div key={f.key}>
                <label htmlFor={id} className="field-label">
                  {f.label} {f.required ? <span className="text-gold-deep" aria-hidden="true">*</span> : <span className="font-normal normal-case tracking-normal text-ink-muted">(opcional)</span>}
                </label>
                <div className="relative">
                {lead(f) ? <span className="pointer-events-none absolute left-3 top-[13px] z-10 text-gold"><Icon name={lead(f)!} size={18} /></span> : null}
                {f.type === "textarea" ? (
                  <textarea {...common} rows={2} maxLength={f.maxLength} placeholder={f.placeholder} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} required={f.required} />
                ) : f.type === "select" ? (
                  <select {...common} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} required={f.required}>
                    <option value="">Selecciona…</option>
                    {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : f.type === "date" ? (
                  <input {...common} type="date" min={minDate || undefined} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} required={f.required} />
                ) : f.type === "number" ? (
                  <input {...common} type="number" inputMode="numeric" min={f.min} max={f.max} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} required={f.required} />
                ) : f.type === "image" ? (
                  <div>
                    <label htmlFor={id} className={`flex min-h-[64px] cursor-pointer items-center gap-3 border border-dashed px-4 py-3 transition-colors ${upload ? "border-gold bg-cream/50" : "border-line bg-white hover:border-gold"}`}>
                      <Icon name={upload ? "check" : "upload"} size={20} className="text-gold-ink" />
                      <span className="it flex-1 truncate !text-[18px]">{uploading ? "Subiendo imagen…" : upload ? upload.name : "Seleccionar imagen"}</span>
                      {upload ? <button type="button" className="text-xs text-gold-deep underline" onClick={(e) => { e.preventDefault(); setUpload(null); }}>Quitar</button> : null}
                    </label>
                    <input id={id} data-field={f.key} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onFile(f, e.target.files?.[0])} aria-describedby={describedBy} />
                  </div>
                ) : f.type === "color" ? (
                  <input {...common} type="text" placeholder={f.placeholder ?? "Ej. rosa pastel"} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <input {...common} type="text" maxLength={f.maxLength} placeholder={f.placeholder} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} required={f.required} />
                )}
                </div>
                {f.help && f.type !== "date" ? <p id={`${id}-help`} className="field-help">{f.help}</p> : null}
                {err ? <p id={`${id}-err`} className="field-error" role="alert">{err}</p> : null}
              </div>
            );
  };

  return (
    <form ref={formRef} onSubmit={addToCart} noValidate className="pform mt-3 space-y-2.5 pb-20 sm:pb-0">
      {variants.length ? (
        useOptions ? (
          groups.map(([key, vals]) => (
            <fieldset key={key}>
              <legend className="field-label">{key}</legend>
              <div className="flex flex-wrap gap-2">
                {vals.map((val) => {
                  const selected = options[key] === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const next = { ...options, [key]: val };
                        if (!variants.some((v) => Object.entries(next).every(([k, o]) => v.options[k] === o))) {
                          const fallback = variants.find((v) => v.options[key] === val);
                          if (fallback) return setOptions({ ...fallback.options });
                        }
                        setOptions(next);
                      }}
                      className={chip(selected, available(key, val))}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))
        ) : (
          <fieldset>
            <legend className="field-label">Opción</legend>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button key={v.id} type="button" aria-pressed={variantId === v.id} onClick={() => setVariantId(v.id)} className={chip(variantId === v.id)}>
                  {v.name}
                </button>
              ))}
            </div>
          </fieldset>
        )
      ) : null}
      {errors.__variant ? <p className="field-error" role="alert">{errors.__variant}</p> : null}

      {fields.length ? (
        <section className="rounded-[20px] border border-blush bg-white/80 p-3 sm:p-3.5" aria-label="Personaliza tu pedido">
          <p className="flex items-center gap-2 font-sans text-[16px] font-extrabold text-chocolate"><Icon name="pencil" size={19} className="text-gold" /> Personaliza tu pedido</p>
          <div className="mt-2.5 grid grid-cols-2 items-start gap-x-3 gap-y-2.5 lg:grid-cols-3">
            {mainFields.map((f) => <div key={f.key} className={f.type === "textarea" || f.type === "image" || f.type === "text" ? "col-span-2 lg:col-span-1" : ""} style={f.type === "textarea" || f.type === "image" ? { gridColumn: "1 / -1" } : undefined}>{renderField(f)}</div>)}
          </div>
          <details className="group mt-3 rounded-xl border border-blush bg-cream/60">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 px-3.5 font-sans text-[13.5px] font-bold text-chocolate">
              <span>Más personalización <span className="font-normal text-ink-muted">(opcional: dedicatoria, imagen, algo extra…)</span></span>
              <Icon name="chevronDown" size={16} className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-3 px-3.5 pb-3.5">
              {moreFields.map((f) => <div key={f.key}>{renderField(f)}</div>)}
              <div>
                <label htmlFor="f-adicional" className="field-label">¿Algo que no está en la lista? <span className="font-normal text-ink-muted">(lo cotizamos aparte)</span></label>
                <textarea id="f-adicional" className="field" rows={2} maxLength={600} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Ej. globo, tarjeta, flores… te confirmamos el valor por WhatsApp." />
              </div>
            </div>
          </details>
        </section>
      ) : (
        <div>
          <label htmlFor="f-adicional" className="field-label">¿Algo que no está en la lista? <span className="font-normal text-ink-muted">(lo cotizamos aparte)</span></label>
          <textarea id="f-adicional" className="field" rows={2} maxLength={600} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Ej. globo, tarjeta, flores…" />
        </div>
      )}

      {optGroups.map((g) => {
        const n = g.options.filter((o) => picked.includes(o.key)).length;
        const hasImages = g.options.some((o) => o.image) || (g.type === "multiple" && g.options.length >= 3);
        const err = errors[`grupo_${g.key}`];
        return (
          <section key={g.key} data-field={`grupo_${g.key}`} tabIndex={-1} className={`rounded-[20px] border p-3 outline-none sm:p-3.5 ${err ? "border-rose-400 bg-rose-50/60" : "border-blush bg-blush/35"}`} aria-label={g.name}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2.5 font-sans text-[17px] font-extrabold text-chocolate"><span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-gold text-gold"><Icon name="plus" size={15} strokeWidth={2.4} /></span> {g.name}{g.required ? <span className="text-gold-deep" aria-hidden="true">*</span> : null}</p>
              {g.description ? <span className="rounded-full bg-white/80 px-3 py-1 font-sans text-[12.5px] font-semibold text-gold-deep">{g.description}</span> : null}
            </div>
            {g.type === "multiple" && g.max > 0 ? <p className="mt-1 text-[12.5px] text-ink-muted">Elige hasta {g.max} ({n}/{g.max})</p> : null}
            <ul className={`mt-3 grid gap-2 ${hasImages ? "grid-cols-3 lg:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`} role={g.type === "single" ? "radiogroup" : "group"} aria-label={g.name}>
              {g.options.filter((o) => o.active !== false).map((o) => {
                const on = picked.includes(o.key);
                const full = g.type === "multiple" && g.max > 0 && n >= g.max && !on;
                return (
                  <li key={o.key} className={`flex flex-col overflow-hidden rounded-2xl border-2 transition-colors ${on ? "border-gold bg-white shadow-sm" : "border-transparent bg-white/70 hover:border-blush"} ${full ? "opacity-45" : ""}`}>
                    <button type="button" role={g.type === "single" ? "radio" : "checkbox"} aria-checked={on} disabled={full} onClick={() => toggle(g, o.key)}
                      className={`flex w-full flex-1 ${hasImages ? "flex-col items-stretch gap-1 p-2 text-left" : "items-center justify-between gap-3 px-4 py-3 text-left"}`}>
                      {hasImages ? (
                        <span className="relative mx-auto block h-11 w-full sm:h-12">
                          {o.image ? <Image src={o.image.url} alt="" fill sizes="96px" className="object-contain" /> : (
                            <span className="mx-auto flex h-full w-12 items-center justify-center rounded-full bg-gradient-to-br from-blush to-[#f9c9a5] font-serif text-[20px] font-bold text-gold-deep" aria-hidden="true">{o.name.trim().charAt(0).toUpperCase() || "+"}</span>
                          )}
                        </span>
                      ) : null}
                      <span className="flex items-start gap-1.5">
                        <span className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center ${g.type === "single" ? "rounded-full" : "rounded-[5px]"} border-2 ${on ? "border-gold bg-gold text-white" : "border-chocolate/40 bg-white"}`}>{on ? <Icon name="check" size={12} strokeWidth={3} /> : null}</span>
                        <span className="flex-1 font-sans text-[12.5px] font-semibold leading-tight text-chocolate sm:text-[13px]">{o.name}</span>
                      </span>
                      {o.price > 0 ? <span className={`mt-auto whitespace-nowrap font-sans text-[12.5px] font-extrabold text-gold-deep sm:text-[13.5px] ${hasImages ? "pl-[24px] max-lg:pl-0 max-xl:pl-0" : ""}`}>+ {formatCOP(o.price)}</span> : null}
                    </button>
                    {on && g.type === "multiple" ? (
                      <div className="flex items-center justify-center gap-1 px-2 pb-2" role="group" aria-label={`Cantidad de ${o.name}`}>
                        <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-blush bg-white text-chocolate transition-colors hover:border-gold disabled:opacity-40" aria-label={`Quitar una unidad de ${o.name}`} disabled={qtyOf(o.key) <= 1} onClick={() => setQtys((q) => ({ ...q, [o.key]: Math.max(1, qtyOf(o.key) - 1) }))}><Icon name="minus" size={14} strokeWidth={2.6} /></button>
                        <span className="w-7 text-center font-sans text-[14px] font-extrabold text-chocolate" aria-live="polite">{qtyOf(o.key)}</span>
                        <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-blush bg-white text-chocolate transition-colors hover:border-gold disabled:opacity-40" aria-label={`Agregar una unidad de ${o.name}`} disabled={qtyOf(o.key) >= MAX_ADDON_QTY} onClick={() => setQtys((q) => ({ ...q, [o.key]: Math.min(MAX_ADDON_QTY, qtyOf(o.key) + 1) }))}><Icon name="plus" size={14} strokeWidth={2.6} /></button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {err ? <p className="field-error" role="alert">{err}</p> : null}
          </section>
        );
      })}

      {addons.length ? (
        <section className="rounded-[20px] border border-blush bg-blush/35 p-3 sm:p-3.5" aria-label="Adicionales">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2.5 font-sans text-[17px] font-extrabold text-chocolate"><span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-gold text-gold"><Icon name="plus" size={15} strokeWidth={2.4} /></span> Adicionales</p>
            <span className="rounded-full bg-white/80 px-3 py-1 font-sans text-[12.5px] font-semibold text-gold-deep">Opcionales · elige la cantidad con + y −</span>
          </div>
          {groupByCategory(addons).map((g) => (
            <div key={g.category} className="mt-3">
              {groupByCategory(addons).length > 1 ? <p className="mb-1.5 font-sans text-[12.5px] font-bold uppercase tracking-[0.12em] text-chocolate/60">{g.category}</p> : null}
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {g.items.map((a) => {
                  const n = clampQty(addonQty[a.key]);
                  return (
                    <li key={a.key} className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition-colors ${n > 0 ? "border-gold shadow-sm" : "border-transparent"}`}>
                      <div className="flex flex-1 flex-col items-center gap-1 p-2 text-center">
                        <span className="relative block h-12 w-full">
                          {a.image ? <Image src={a.image.url} alt="" fill sizes="96px" className="object-contain" /> : (
                            <span className="mx-auto flex h-full w-12 items-center justify-center rounded-full bg-gradient-to-br from-blush to-[#f9c9a5] font-serif text-[20px] font-bold text-gold-deep" aria-hidden="true">{a.name.trim().charAt(0).toUpperCase() || "+"}</span>
                          )}
                        </span>
                        <span className="font-sans text-[13px] font-semibold leading-tight text-chocolate">{a.name}</span>
                        {a.description ? <span className="text-[11.5px] leading-tight text-ink-muted">{a.description}</span> : null}
                        <span className="mt-auto whitespace-nowrap font-sans text-[13px] font-extrabold text-gold-deep">{formatCOP(a.price)} <span className="font-semibold text-chocolate/60">c/u</span></span>
                      </div>
                      <div className="flex items-center justify-center gap-1 px-2 pb-2" role="group" aria-label={`Cantidad de ${a.name}`}>
                        <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-blush bg-white text-chocolate transition-colors hover:border-gold disabled:opacity-40" aria-label={`Quitar una unidad de ${a.name}`} disabled={n <= 0} onClick={() => setAddon(a.key, n - 1)}><Icon name="minus" size={14} strokeWidth={2.6} /></button>
                        <span className="w-7 text-center font-sans text-[14px] font-extrabold text-chocolate" aria-live="polite">{n}</span>
                        <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-blush bg-white text-chocolate transition-colors hover:border-gold disabled:opacity-40" aria-label={`Agregar una unidad de ${a.name}`} disabled={n >= MAX_ADDON_QTY} onClick={() => setAddon(a.key, n + 1)}><Icon name="plus" size={14} strokeWidth={2.6} /></button>
                      </div>
                      {n > 0 ? <p className="bg-gold/10 px-2 py-1 text-center font-sans text-[12.5px] font-bold text-gold-deep">{n} × {formatCOP(a.price)} = {formatCOP(a.price * n)}</p> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      {Object.keys(errors).some((k) => errors[k]) ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800" role="alert">
          Antes de agregar, falta completar: {[...optGroups.filter((g) => errors[`grupo_${g.key}`]).map((g) => g.name), ...fields.filter((f) => errors[f.key]).map((f) => f.label), ...(errors.__variant ? ["la variante"] : [])].join(", ")}.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[20px] border border-blush bg-white p-2.5 sm:p-3">
        <QuantityStepper value={qty} min={product.min_quantity} max={product.max_quantity} step={product.quantity_step} label={product.name} onChange={setQty} />
        <div className="min-w-[150px] flex-1">
          <p className="font-sans text-[15px] font-bold text-chocolate">Total: <span className="text-[26px] font-extrabold text-gold-deep">{formatCOP(unitPrice * qty)}</span>
            {compare && compare > baseUnit ? <span className="ml-2 text-sm font-normal text-ink-muted line-through">{formatCOP(compare * qty)}</span> : null}</p>
          <p className="text-[12.5px] text-ink-muted">{qty > 1 ? `${qty} ${product.quantity_label} · ` : ""}{formatCOP(baseUnit * qty)} base{addonsTotal ? ` + ${formatCOP(addonsTotal * qty)} adicionales` : ""}</p>
        </div>
        <button type="submit" className="btn hidden w-full sm:inline-flex sm:w-auto sm:min-w-[220px]" disabled={soldOut || uploading}>
          <Icon name="bag" size={18} /> {soldOut ? "Agotado" : added ? "Agregado al carrito" : "Agregar al carrito"}
        </button>
      </div>
      {/* Móvil: barra de compra fija con el total y el botón */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-blush bg-cream/95 px-4 py-3 backdrop-blur sm:hidden">
        <p className="font-sans text-[13px] font-bold leading-tight text-chocolate">Total<br /><span className="text-[22px] font-extrabold text-gold-deep">{formatCOP(unitPrice * qty)}</span></p>
        <button type="submit" className="btn flex-1" disabled={soldOut || uploading}>
          <Icon name="bag" size={18} /> {soldOut ? "Agotado" : added ? "Agregado" : "Agregar al carrito"}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{added ? `${product.name} se agregó al carrito.` : ""}</p>
    </form>
  );
}
