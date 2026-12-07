"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card, adminBtn, adminBtnDanger, adminBtnOutline } from "../ui";
import { CheckLine, Field, FormMessage, NullableNumField, NumField, Note, SelectField } from "./fields";
import { formatCOP } from "@/lib/format";
import { availableUnits, formatQuantity, quoteMath, recipeCost, unitLabel } from "@/lib/cotizador/calc";
import type { CotizadorSettings } from "@/lib/cms/settings";
import type { Ingredient, ProductLite, Recipe } from "@/lib/cotizador/types";
import { deleteRecipeAction, saveRecipeAction } from "@/app/admin/(panel)/cotizaciones/actions";

export function RecetasTab({ recipes, ingredients, products, settings }: { recipes: Recipe[]; ingredients: Ingredient[]; products: ProductLite[]; settings: CotizadorSettings }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  return (
    <div className="space-y-4">
      <Card
        title="Recetas y costos"
        actions={<button type="button" className={adminBtn} disabled={ingredients.length === 0} onClick={() => setEditing(editing === "new" ? null : "new")}>{editing === "new" ? "Cerrar" : "Nueva receta"}</button>}
      >
        {ingredients.length === 0 ? (
          <Note tone="amber">Primero registra tus ingredientes en la pestaña «Ingredientes e inventario». Sin precios de compra no se pueden calcular los costos.</Note>
        ) : null}
        <div className="mt-3 space-y-3">
          {editing === "new" ? (
            <div className="rounded-2xl border border-line bg-cream/40 p-4">
              <RecipeForm ingredients={ingredients} products={products} settings={settings} onDone={() => setEditing(null)} />
            </div>
          ) : null}
          {recipes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-muted">Aún no hay recetas. Crea una para calcular el costo por unidad.</p>
          ) : null}
          {recipes.map((recipe) => {
            const cost = recipeCost(recipe, byId, settings);
            const suggestion = quoteMath({
              costPerUnit: cost.costPerUnit,
              quantity: 1,
              marginPercent: settings.default_margin_percent,
              deliveryFee: 0,
              extraCosts: 0,
              manualUnitPrice: null,
              rounding: settings.rounding,
            });
            const max = availableUnits(recipe, byId);
            const open = editing === recipe.id;
            const product = products.find((p) => p.id === recipe.product_id);
            return (
              <div key={recipe.id} className="rounded-2xl bg-white ring-1 ring-line">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-[220px]">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {recipe.name}
                      {!recipe.is_active ? <Badge>Inactiva</Badge> : null}
                      {cost.hasPackagingIngredient ? <Badge tone="bg-amber-50 text-amber-800 ring-amber-200">Empaque en receta</Badge> : null}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {product ? `Producto: ${product.name} · ` : ""}
                      {recipe.items?.length ?? 0} ingredientes · {formatQuantity(recipe.prep_minutes)} min de preparación
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-right sm:grid-cols-3">
                    <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Costo / unidad</span><span className="font-semibold">{formatCOP(cost.costPerUnit)}</span></div>
                    <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Sugerido ({settings.default_margin_percent}%)</span><span className="font-semibold">{formatCOP(suggestion.finalUnitPrice)}</span></div>
                    <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Alcanza para</span><span className={`font-semibold ${max === 0 ? "text-rose-700" : ""}`}>{max === null ? "—" : `${max} u`}</span></div>
                  </div>
                  <button type="button" className={adminBtnOutline} onClick={() => setEditing(open ? null : recipe.id)}>{open ? "Cerrar" : "Editar"}</button>
                </div>
                {open ? (
                  <div className="border-t border-line p-4">
                    <RecipeForm initial={recipe} ingredients={ingredients} products={products} settings={settings} onDone={() => setEditing(null)} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

type ItemDraft = { ingredient_id: string; quantity_base: number };

function RecipeForm({ initial, ingredients, products, settings, onDone }: { initial?: Recipe; ingredients: Ingredient[]; products: ProductLite[]; settings: CotizadorSettings; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [v, setV] = useState({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    product_id: initial?.product_id ?? "",
    prep_minutes: initial?.prep_minutes ?? 0,
    packaging_per_unit: initial?.packaging_per_unit ?? null,
    other_per_unit: initial?.other_per_unit ?? null,
    is_active: initial?.is_active ?? true,
  });
  const [items, setItems] = useState<ItemDraft[]>(
    initial?.items?.length
      ? initial.items.map((i) => ({ ingredient_id: i.ingredient_id, quantity_base: i.quantity_base }))
      : [{ ingredient_id: ingredients[0]?.id ?? "", quantity_base: 1 }],
  );
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const draft: Recipe = {
    id: initial?.id ?? "",
    name: v.name,
    description: v.description,
    product_id: v.product_id || null,
    prep_minutes: v.prep_minutes,
    packaging_per_unit: v.packaging_per_unit,
    other_per_unit: v.other_per_unit,
    is_active: v.is_active,
    created_at: "",
    updated_at: "",
    items: items.map((item, index) => ({ id: String(index), recipe_id: initial?.id ?? "", ingredient_id: item.ingredient_id, quantity_base: item.quantity_base, ingredient: byId.get(item.ingredient_id) ?? null })),
  };
  const cost = recipeCost(draft, byId, settings);
  const suggestion = quoteMath({
    costPerUnit: cost.costPerUnit,
    quantity: 1,
    marginPercent: settings.default_margin_percent,
    deliveryFee: 0,
    extraCosts: 0,
    manualUnitPrice: null,
    rounding: settings.rounding,
  });

  const updateItem = (index: number, patch: Partial<ItemDraft>) => setItems((list) => list.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre de la receta" className="sm:col-span-2">
          <input className="field" value={v.name} maxLength={140} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Ej. Alfajor de arequipe" />
        </Field>
        <Field label="Descripción (opcional)" className="sm:col-span-2">
          <textarea className="field" rows={2} maxLength={1200} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </Field>
        <SelectField
          label="Producto de la tienda (opcional)"
          value={v.product_id}
          onChange={(x) => setV({ ...v, product_id: x })}
          options={[{ value: "", label: "Sin producto vinculado" }, ...products.map((p) => ({ value: p.id, label: p.name }))]}
          help="Solo informativo: enlaza la receta con un producto del catálogo."
        />
        <NumField label="Minutos de preparación" value={v.prep_minutes} onChange={(x) => setV({ ...v, prep_minutes: x })} suffix="min" help={`Mano de obra por unidad: ${formatCOP(cost.laborPerUnit)}`} />
      </div>

      <div className="rounded-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-semibold">Ingredientes por unidad</p>
          <button
            type="button"
            className={adminBtnOutline}
            onClick={() => {
              const used = new Set(items.map((i) => i.ingredient_id));
              const next = ingredients.find((i) => !used.has(i.id));
              if (next) setItems([...items, { ingredient_id: next.id, quantity_base: 1 }]);
            }}
          >
            Agregar
          </button>
        </div>
        <div className="space-y-3 p-4">
          {items.map((item, index) => {
            const ing = byId.get(item.ingredient_id);
            return (
              <div key={index} className="grid items-end gap-3 sm:grid-cols-[1fr_180px_auto]">
                <SelectField
                  label="Ingrediente"
                  value={item.ingredient_id}
                  onChange={(x) => updateItem(index, { ingredient_id: x })}
                  options={ingredients.map((i) => ({ value: i.id, label: `${i.name} (${unitLabel(i.base_unit)})` }))}
                />
                <NumField label={`Cantidad${ing ? ` (${unitLabel(ing.base_unit)})` : ""}`} value={item.quantity_base} min={0.001} onChange={(x) => updateItem(index, { quantity_base: x })} help={ing ? `Costo: ${formatCOP((ing.purchase_content > 0 ? ing.purchase_price / ing.purchase_content : 0) * item.quantity_base)}` : undefined} />
                <button type="button" className={`${adminBtnDanger} mb-5`} disabled={items.length === 1} onClick={() => setItems(items.filter((_, i) => i !== index))}>Quitar</button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <NullableNumField label="Empaque por unidad (COP)" value={v.packaging_per_unit} onChange={(x) => setV({ ...v, packaging_per_unit: x })} help="Vacío = usar el costo de Configuración. Si la receta incluye un ingrediente marcado como empaque, este valor se ignora." />
        <NullableNumField label="Otros costos por unidad (COP)" value={v.other_per_unit} onChange={(x) => setV({ ...v, other_per_unit: x })} help="Vacío = usar el valor de Configuración." />
      </div>
      <CheckLine label="Receta activa (disponible para cotizar)" checked={v.is_active} onChange={(x) => setV({ ...v, is_active: x })} />

      <div className="rounded-2xl bg-cream/70 p-4 text-sm ring-1 ring-line">
        <p className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-muted">Costo de una unidad</p>
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <Row label="Ingredientes" value={formatCOP(cost.ingredientsCostPerUnit)} />
          <Row label="Mano de obra" value={formatCOP(cost.laborPerUnit)} />
          <Row label="Empaque" value={formatCOP(cost.packagingPerUnit)} />
          <Row label="Servicios (luz, gas, agua)" value={formatCOP(cost.servicesPerUnit)} />
          <Row label="Otros" value={formatCOP(cost.otherPerUnit)} />
          <Row label="Costo total" value={formatCOP(cost.costPerUnit)} strong />
        </div>
        <p className="mt-3 text-xs text-ink-muted">Precio sugerido con margen de {settings.default_margin_percent}%: <strong className="text-ink">{formatCOP(suggestion.finalUnitPrice)}</strong> · Inventario alcanza para {cost.maxUnits === null ? "—" : `${cost.maxUnits} u`}{cost.limitingIngredient ? ` (limitado por ${cost.limitingIngredient})` : ""}.</p>
      </div>

      {msg ? <FormMessage ok={msg.ok} text={msg.text} /> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={adminBtn}
          disabled={pending || ingredients.length === 0}
          onClick={() =>
            start(async () => {
              const r = await saveRecipeAction({
                id: initial?.id,
                name: v.name,
                description: v.description,
                product_id: v.product_id || null,
                prep_minutes: v.prep_minutes,
                packaging_per_unit: v.packaging_per_unit,
                other_per_unit: v.other_per_unit,
                is_active: v.is_active,
                items: items.filter((i) => i.ingredient_id && i.quantity_base > 0),
              });
              if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
              router.refresh();
              onDone();
            })
          }
        >
          {pending ? "Guardando…" : "Guardar receta"}
        </button>
        {initial ? (
          <button
            type="button"
            className={adminBtnDanger}
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!confirm(`¿Eliminar la receta «${initial.name}»? Las cotizaciones y producciones ya guardadas conservan su historial.`)) return;
                const r = await deleteRecipeAction(initial.id);
                if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
                router.refresh();
                onDone();
              })
            }
          >
            Eliminar receta
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 border-b border-line/60 py-1 ${strong ? "font-semibold" : ""}`}>
      <span className="text-ink-muted">{label}</span>
      <span>{value}</span>
    </div>
  );
}
