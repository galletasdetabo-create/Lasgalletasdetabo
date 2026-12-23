"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card, adminBtn, adminBtnOutline } from "../ui";
import { Field, FormMessage, NullableNumField, NumField, Note, SelectField } from "./fields";
import { formatCOP } from "@/lib/format";
import { availableUnits, quoteMath, recipeCost, ROUNDING_OPTIONS } from "@/lib/cotizador/calc";
import type { CotizadorRounding, CotizadorSettings } from "@/lib/cms/settings";
import type { Ingredient, Recipe } from "@/lib/cotizador/types";
import { saveQuoteAction } from "@/app/admin/(panel)/cotizaciones/actions";

export function CotizadorTab({ recipes, ingredients, settings }: { recipes: Recipe[]; ingredients: Ingredient[]; settings: CotizadorSettings }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState<{ id: string; number: string } | null>(null);

  const activeRecipes = recipes.filter((r) => r.is_active);
  const [recipeId, setRecipeId] = useState(activeRecipes[0]?.id ?? recipes[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [margin, setMargin] = useState(settings.default_margin_percent);
  const [delivery, setDelivery] = useState(settings.default_delivery_fee);
  const [extras, setExtras] = useState(0);
  const [manualPrice, setManualPrice] = useState<number | null>(null);
  const [rounding, setRounding] = useState<CotizadorRounding>(settings.rounding);
  const [validityDays, setValidityDays] = useState(settings.quote_validity_days);
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [notes, setNotes] = useState("");

  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const recipe = recipes.find((r) => r.id === recipeId) ?? activeRecipes[0] ?? recipes[0];
  const cost = useMemo(() => (recipe ? recipeCost(recipe, byId, settings) : null), [recipe, byId, settings]);
  const math = useMemo(
    () =>
      quoteMath({
        costPerUnit: cost?.costPerUnit ?? 0,
        quantity,
        marginPercent: margin,
        deliveryFee: delivery,
        extraCosts: extras,
        manualUnitPrice: manualPrice,
        rounding,
      }),
    [cost?.costPerUnit, quantity, margin, delivery, extras, manualPrice, rounding],
  );
  const max = recipe ? availableUnits(recipe, byId) : null;

  if (recipes.length === 0) {
    return (
      <Card title="Cotizador">
        <Note tone="amber">Para cotizar necesitas al menos una receta. Ve a la pestaña «Recetas» y crea la primera con sus ingredientes.</Note>
      </Card>
    );
  }

  const summary = recipe
    ? [
        `Cotización${saved ? ` ${saved.number}` : ""} — Las Galletas de Tabo`,
        `Receta: ${recipe.name}`,
        `Cantidad: ${quantity}`,
        `Precio unitario: ${formatCOP(math.finalUnitPrice)}`,
        `Total: ${formatCOP(math.totalSale)}`,
        `Válida por ${validityDays} días`,
        customerName ? `Cliente: ${customerName}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  return (
    <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
      <Card title="Datos de la cotización">
        <div className="grid gap-4">
          <SelectField
            label="Receta"
            value={recipe?.id ?? ""}
            onChange={setRecipeId}
            options={recipes.map((r) => ({ value: r.id, label: `${r.name}${r.is_active ? "" : " (inactiva)"}` }))}
            help={recipe ? `${recipe.items?.length ?? 0} ingredientes · costo ${formatCOP(cost?.costPerUnit ?? 0)} por unidad` : undefined}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <NumField label="Cantidad" value={quantity} min={1} step={1} onChange={(x) => setQuantity(Math.max(1, Math.floor(x)))} suffix="u" />
            <NumField label="Margen" value={margin} min={0} step={1} onChange={setMargin} suffix="%" help="Sobre la venta" />
            <SelectField label="Redondeo" value={rounding} onChange={(x) => setRounding(x as CotizadorRounding)} options={ROUNDING_OPTIONS} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumField label="Domicilio" value={delivery} onChange={setDelivery} suffix="$" />
            <NumField label="Costos extra" value={extras} onChange={setExtras} suffix="$" />
            <NumField label="Vigencia" value={validityDays} onChange={setValidityDays} suffix="días" help="0 = sin fecha" />
          </div>
          <NullableNumField
            label="Precio unitario manual (opcional)"
            value={manualPrice}
            onChange={setManualPrice}
            placeholder={`Recomendado: ${formatCOP(math.recommendedUnitPrice)}`}
            help="Déjalo vacío para usar el precio recomendado con el margen."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cliente (opcional)">
              <input className="field" value={customerName} maxLength={140} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nombre o referencia" />
            </Field>
            <Field label="Contacto (opcional)">
              <input className="field" value={customerContact} maxLength={140} onChange={(e) => setCustomerContact(e.target.value)} placeholder="WhatsApp, correo…" />
            </Field>
          </div>
          <Field label="Notas (opcional)">
            <textarea className="field" rows={2} maxLength={1200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Detalles del pedido, personalización, fecha de entrega…" />
          </Field>
        </div>

        {msg ? <div className="mt-4"><FormMessage ok={msg.ok} text={msg.text} /></div> : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            className={adminBtn}
            disabled={pending || !recipe}
            onClick={() =>
              start(async () => {
                if (!recipe) return;
                const r = await saveQuoteAction({
                  recipe_id: recipe.id,
                  quantity,
                  margin_percent: margin,
                  delivery_fee: delivery,
                  extra_costs: extras,
                  manual_unit_price: manualPrice,
                  rounding,
                  customer_name: customerName,
                  customer_contact: customerContact,
                  notes,
                  validity_days: validityDays,
                });
                if (!r.ok) {
                  setSaved(null);
                  return setMsg({ ok: false, text: r.error ?? "Error" });
                }
                setSaved({ id: r.id, number: r.number });
                setMsg({ ok: true, text: `Cotización ${r.number} guardada.` });
                router.refresh();
              })
            }
          >
            {pending ? "Guardando…" : "Guardar cotización"}
          </button>
          <button
            type="button"
            className={adminBtnOutline}
            disabled={!recipe}
            onClick={() => {
              if (!navigator.clipboard) return setMsg({ ok: false, text: "Tu navegador no permite copiar al portapapeles." });
              navigator.clipboard.writeText(summary).then(
                () => setMsg({ ok: true, text: "Resumen copiado." }),
                () => setMsg({ ok: false, text: "No se pudo copiar el resumen." }),
              );
            }}
          >
            Copiar resumen
          </button>
        </div>
      </Card>

      <div className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
        <Card title="Resumen">
          {recipe ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-serif text-xl">{recipe.name}</p>
                  <p className="text-xs text-ink-muted">{quantity} {quantity === 1 ? "unidad" : "unidades"} · margen {margin}%</p>
                </div>
                <Badge tone={max === null ? undefined : max >= quantity ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200"}>
                  {max === null ? "Sin inventario" : `Alcanza ${max} u`}
                </Badge>
              </div>

              <div className="rounded-2xl bg-cream/70 p-4 text-sm ring-1 ring-line">
                <p className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-muted">Costo por unidad</p>
                <Row label="Ingredientes" value={formatCOP(cost?.ingredientsCostPerUnit ?? 0)} />
                <Row label="Mano de obra" value={formatCOP(cost?.laborPerUnit ?? 0)} />
                <Row label="Empaque" value={formatCOP(cost?.packagingPerUnit ?? 0)} />
                <Row label="Servicios" value={formatCOP(cost?.servicesPerUnit ?? 0)} />
                <Row label="Otros" value={formatCOP(cost?.otherPerUnit ?? 0)} />
                <Row label="Costo total / unidad" value={formatCOP(cost?.costPerUnit ?? 0)} strong />
              </div>

              <div className="space-y-1 text-sm">
                <Row label="Precio recomendado / unidad" value={formatCOP(math.recommendedUnitPrice)} />
                <Row label="Precio de venta / unidad" value={formatCOP(math.finalUnitPrice)} strong />
                <Row label="Costo total del pedido" value={formatCOP(math.totalCost)} />
                <Row label="Venta total" value={formatCOP(math.totalSale)} strong />
                <Row label="Ganancia" value={formatCOP(math.profit)} />
                <Row label="Margen real" value={math.realMargin === null ? "—" : `${math.realMargin.toFixed(1)}%`} />
              </div>

              {(cost?.costPerUnit ?? 0) === 0 ? <Note tone="amber">El costo es cero. Revisa los precios de compra de los ingredientes y la configuración de costos.</Note> : null}
              {max !== null && quantity > max ? <Note tone="rose">El inventario actual alcanza para {max} unidades. El stock solo se descuenta al confirmar la producción.</Note> : null}
              {cost?.hasPackagingIngredient ? <Note>La receta incluye empaque inventariado; no se suma el costo de empaque de Configuración.</Note> : null}
              {manualPrice ? <Note>Estás usando un precio manual: el margen mostrado es el real resultante.</Note> : null}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Selecciona una receta.</p>
          )}
        </Card>

        <Card title="Cómo se calcula">
          <ul className="space-y-2 text-xs text-ink-muted">
            <li>Mano de obra por unidad = valor de la hora ÷ 60 × minutos de preparación.</li>
            <li>Costo del pedido = costo por unidad × cantidad + domicilio + extras.</li>
            <li>Precio recomendado = costo total del pedido ÷ cantidad ÷ (1 − margen).</li>
            <li>El margen es sobre la venta; el redondeo sube el precio y el margen real se recalcula.</li>
            <li>La cotización no descuenta inventario: el stock baja solo al confirmar la producción.</li>
          </ul>
        </Card>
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
