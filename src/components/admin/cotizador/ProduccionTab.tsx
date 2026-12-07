"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card, adminBtn, adminBtnDanger, adminBtnOutline } from "../ui";
import { Field, FormMessage, NullableNumField, NumField, Note, SelectField } from "./fields";
import { formatCOP, formatDate } from "@/lib/format";
import { availableUnits, quoteMath, QUOTE_STATUS_LABELS, recipeCost } from "@/lib/cotizador/calc";
import type { CotizadorSettings } from "@/lib/cms/settings";
import type { Ingredient, Production, Quote, QuoteStatus, Recipe } from "@/lib/cotizador/types";
import {
  cancelProductionAction,
  confirmProductionAction,
  convertQuoteAction,
  deleteQuoteAction,
  updateQuoteStatusAction,
} from "@/app/admin/(panel)/cotizaciones/actions";

const QUOTE_TONE: Record<QuoteStatus, string> = {
  borrador: "bg-stone-100 text-stone-700 ring-stone-200",
  enviada: "bg-sky-50 text-sky-800 ring-sky-200",
  aceptada: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  rechazada: "bg-rose-50 text-rose-800 ring-rose-200",
  vencida: "bg-amber-50 text-amber-800 ring-amber-200",
  convertida: "bg-violet-50 text-violet-800 ring-violet-200",
};

export function ProduccionTab({
  quotes,
  productions,
  recipes,
  ingredients,
  settings,
}: {
  quotes: Quote[];
  productions: Production[];
  recipes: Recipe[];
  ingredients: Ingredient[];
  settings: CotizadorSettings;
}) {
  const openQuotes = quotes.filter((q) => q.status !== "convertida" && q.status !== "rechazada" && q.status !== "vencida");
  const confirmed = productions.filter((p) => p.status === "confirmada");
  const totals = confirmed.reduce(
    (acc, p) => ({ sale: acc.sale + p.total_sale, profit: acc.profit + p.profit }),
    { sale: 0, profit: 0 },
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat label="Cotizaciones abiertas" value={String(openQuotes.length)} hint="Pendientes de convertir" />
        <MiniStat label="Producciones confirmadas" value={String(confirmed.length)} hint="Historial con stock descontado" />
        <MiniStat label="Venta producida" value={formatCOP(totals.sale)} hint={`Ganancia ${formatCOP(totals.profit)}`} />
      </div>

      <ProductionForm recipes={recipes} ingredients={ingredients} settings={settings} />

      <Card title="Cotizaciones">
        {quotes.length === 0 ? (
          <p className="text-sm text-ink-muted">Aún no hay cotizaciones. Crea una en la pestaña «Cotizador».</p>
        ) : (
          <div className="space-y-3">
            {quotes.map((quote) => (
              <QuoteRow key={quote.id} quote={quote} disabled={quote.status === "convertida"} />
            ))}
          </div>
        )}
      </Card>

      <Card title="Producciones">
        {productions.length === 0 ? (
          <p className="text-sm text-ink-muted">Al confirmar una producción se descuenta el inventario y queda el registro con costos históricos.</p>
        ) : (
          <div className="space-y-3">
            {productions.map((p) => (
              <ProductionRow key={p.id} production={p} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function ProductionForm({ recipes, ingredients, settings }: { recipes: Recipe[]; ingredients: Ingredient[]; settings: CotizadorSettings }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const active = recipes.filter((r) => r.is_active);
  const [recipeId, setRecipeId] = useState(active[0]?.id ?? recipes[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [manualPrice, setManualPrice] = useState<number | null>(null);
  const [customerRef, setCustomerRef] = useState("");
  const [notes, setNotes] = useState("");

  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const recipe = recipes.find((r) => r.id === recipeId) ?? active[0] ?? recipes[0];
  const cost = recipe ? recipeCost(recipe, byId, settings) : null;
  const math = quoteMath({
    costPerUnit: cost?.costPerUnit ?? 0,
    quantity,
    marginPercent: settings.default_margin_percent,
    deliveryFee: 0,
    extraCosts: 0,
    manualUnitPrice: null,
    rounding: settings.rounding,
  });
  const unitPrice = manualPrice ?? math.finalUnitPrice;
  const totalSale = unitPrice * quantity;
  const totalCost = Math.round((cost?.costPerUnit ?? 0) * quantity);
  const profit = totalSale - totalCost;
  const max = recipe ? availableUnits(recipe, byId) : null;

  return (
    <Card title="Nueva producción">
      {recipes.length === 0 ? (
        <Note tone="amber">Primero crea una receta con ingredientes para poder producir.</Note>
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Receta"
              value={recipe?.id ?? ""}
              onChange={setRecipeId}
              options={recipes.map((r) => ({ value: r.id, label: `${r.name}${r.is_active ? "" : " (inactiva)"}` }))}
              help={max === null ? "Sin ingredientes" : `Inventario alcanza para ${max} unidades`}
            />
            <NumField label="Cantidad a producir" value={quantity} min={1} step={1} onChange={(x) => setQuantity(Math.max(1, Math.floor(x)))} suffix="u" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <NullableNumField
              label="Precio de venta por unidad (opcional)"
              value={manualPrice}
              onChange={setManualPrice}
              placeholder={`Recomendado: ${formatCOP(math.finalUnitPrice)}`}
              help="Vacío = precio recomendado con el margen de Configuración."
            />
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-cream/70 p-3 text-sm ring-1 ring-line">
              <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Costo total</span><span className="font-semibold">{formatCOP(totalCost)}</span></div>
              <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Venta total</span><span className="font-semibold">{formatCOP(totalSale)}</span></div>
              <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Ganancia</span><span className="font-semibold">{formatCOP(profit)}</span></div>
              <div><span className="block text-[0.65rem] uppercase tracking-wide text-ink-muted">Precio / unidad</span><span className="font-semibold">{formatCOP(unitPrice)}</span></div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cliente o referencia (opcional)">
              <input className="field" value={customerRef} maxLength={140} onChange={(e) => setCustomerRef(e.target.value)} />
            </Field>
            <Field label="Notas (opcional)">
              <input className="field" value={notes} maxLength={1200} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          {max !== null && quantity > max ? <Note tone="rose">El inventario actual alcanza para {max} unidades. Registra compras o ajusta el stock antes de confirmar.</Note> : null}
          {msg ? <FormMessage ok={msg.ok} text={msg.text} /> : null}
          <div>
            <button
              type="button"
              className={adminBtn}
              disabled={pending || !recipe || quantity < 1}
              onClick={() =>
                start(async () => {
                  if (!recipe) return;
                  if (!confirm(`¿Confirmar la producción de ${quantity} × ${recipe.name}? Se descontará el inventario.`)) return;
                  const r = await confirmProductionAction({
                    recipe_id: recipe.id,
                    quantity,
                    unit_sale_price: unitPrice,
                    customer_ref: customerRef,
                    notes,
                  });
                  if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
                  const result = r.result as { number?: string } | null;
                  setMsg({ ok: true, text: `Producción ${result?.number ?? ""} confirmada.` });
                  router.refresh();
                })
              }
            >
              {pending ? "Confirmando…" : "Confirmar producción"}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function QuoteRow({ quote, disabled }: { quote: Quote; disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const converted = Boolean(quote.converted_production_id) || quote.status === "convertida";
  const canConvert = !converted && quote.status !== "rechazada" && quote.status !== "vencida";

  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {quote.number}
            <Badge tone={QUOTE_TONE[quote.status]}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
            {quote.valid_until ? <span className="text-xs font-normal text-ink-muted">vence {formatDate(quote.valid_until)}</span> : null}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {quote.recipe_name} · {quote.quantity} × {formatCOP(quote.unit_price)} = <strong className="text-ink">{formatCOP(quote.total_sale)}</strong>
            {quote.customer_name ? ` · ${quote.customer_name}` : ""} · {formatDate(quote.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!converted ? (
            <select
              className="field max-w-[140px] text-xs"
              value={quote.status}
              disabled={pending || disabled}
              aria-label={`Estado de ${quote.number}`}
              onChange={(e) =>
                start(async () => {
                  const r = await updateQuoteStatusAction({ id: quote.id, status: e.target.value });
                  if (!r.ok) return setMsg(r.error ?? "Error");
                  router.refresh();
                })
              }
            >
              {(["borrador", "enviada", "aceptada", "rechazada", "vencida"] as const).map((status) => (
                <option key={status} value={status}>{QUOTE_STATUS_LABELS[status]}</option>
              ))}
            </select>
          ) : null}
          {canConvert ? (
            <button
              type="button"
              className={adminBtn}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  if (!confirm(`Convertir ${quote.number} en producción y descontar inventario?`)) return;
                  const r = await convertQuoteAction(quote.id);
                  if (!r.ok) return setMsg(r.error ?? "Error");
                  router.refresh();
                })
              }
            >
              Producir
            </button>
          ) : null}
          {!converted ? (
            <button
              type="button"
              className={adminBtnDanger}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  if (!confirm(`¿Eliminar la cotización ${quote.number}?`)) return;
                  const r = await deleteQuoteAction(quote.id);
                  if (!r.ok) return setMsg(r.error ?? "Error");
                  router.refresh();
                })
              }
            >
              Eliminar
            </button>
          ) : null}
        </div>
      </div>
      {msg ? <p className="mt-2 text-sm text-rose-700" role="alert">{msg}</p> : null}
    </div>
  );
}

function ProductionRow({ production }: { production: Production }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const cancelled = production.status === "anulada";

  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {production.number}
            <Badge tone={cancelled ? "bg-rose-50 text-rose-800 ring-rose-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}>{cancelled ? "Anulada" : "Confirmada"}</Badge>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {production.recipe_name} · {production.quantity} × {formatCOP(production.unit_sale_price)} = <strong className="text-ink">{formatCOP(production.total_sale)}</strong> · costo {formatCOP(production.total_cost)} · ganancia {formatCOP(production.profit)} · {formatDate(production.created_at)}
            {production.customer_ref ? ` · ${production.customer_ref}` : ""}
          </p>
          {cancelled && production.cancel_reason ? <p className="mt-1 text-xs text-rose-700">Motivo: {production.cancel_reason}</p> : null}
        </div>
        {!cancelled ? (
          <button
            type="button"
            className={adminBtnOutline}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const reason = prompt(`Motivo para anular ${production.number}. Se devolverá el inventario.`);
                if (!reason || reason.trim().length < 3) return;
                const r = await cancelProductionAction({ id: production.id, reason });
                if (!r.ok) return setMsg(r.error ?? "Error");
                router.refresh();
              })
            }
          >
            Anular y devolver stock
          </button>
        ) : null}
      </div>
      {msg ? <p className="mt-2 text-sm text-rose-700" role="alert">{msg}</p> : null}
    </div>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}
