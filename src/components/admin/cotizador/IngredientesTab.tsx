"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card, Table, adminBtn, adminBtnOutline, adminBtnDanger } from "../ui";
import { CheckLine, Field, FormMessage, NumField, SelectField } from "./fields";
import { formatCOP } from "@/lib/format";
import {
  MOVEMENT_LABELS,
  formatQuantity,
  ingredientUnitCost,
  isLowStock,
  unitLabel,
} from "@/lib/cotizador/calc";
import type { CotizadorSettings } from "@/lib/cms/settings";
import type { Ingredient, IngredientMovement, IngredientUnit, MovementKind } from "@/lib/cotizador/types";
import {
  adjustStockAction,
  deleteIngredientAction,
  registerPurchaseAction,
  saveIngredientAction,
} from "@/app/admin/(panel)/cotizaciones/actions";

type Mode = { type: "new" } | { type: "edit"; id: string } | { type: "purchase"; id: string } | { type: "adjust"; id: string } | null;

const UNIT_OPTIONS: { value: IngredientUnit; label: string }[] = [
  { value: "g", label: "Gramos (g)" },
  { value: "ml", label: "Mililitros (ml)" },
  { value: "unidad", label: "Unidades" },
];

const KIND_TONE: Record<MovementKind, string> = {
  initial: "bg-stone-100 text-stone-700 ring-stone-200",
  purchase: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  adjustment: "bg-sky-50 text-sky-800 ring-sky-200",
  consumption: "bg-rose-50 text-rose-800 ring-rose-200",
  reversal: "bg-amber-50 text-amber-800 ring-amber-200",
};

export function IngredientesTab({ ingredients, movements, settings }: { ingredients: Ingredient[]; movements: IngredientMovement[]; settings: CotizadorSettings }) {
  const [mode, setMode] = useState<Mode>(null);
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const totals = useMemo(() => {
    let value = 0;
    let low = 0;
    for (const ing of ingredients) {
      value += ing.stock_base * ingredientUnitCost(ing);
      if (isLowStock(ing, settings.low_stock_threshold)) low += 1;
    }
    return { value, low };
  }, [ingredients, settings.low_stock_threshold]);

  const active = mode && mode.type !== "new" ? byId.get(mode.id) : undefined;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat label="Ingredientes" value={String(ingredients.length)} hint="Incluye empaques" />
        <MiniStat label="Valor del inventario" value={formatCOP(totals.value)} hint="A precio de la última compra" />
        <MiniStat label="Stock bajo" value={String(totals.low)} hint={totals.low ? "Registra compras o ajusta" : "Todo con existencias"} tone={totals.low ? "text-rose-700" : undefined} />
      </div>

      <Card title="Ingredientes e inventario" actions={<button type="button" className={adminBtn} onClick={() => setMode(mode?.type === "new" ? null : { type: "new" })}>{mode?.type === "new" ? "Cerrar" : "Nuevo ingrediente"}</button>}>
        <div className="space-y-3">
          {ingredients.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-muted">
              Aún no hay ingredientes. Crea el primero con su precio de compra para empezar a calcular costos.
            </p>
          ) : null}

          {mode?.type === "new" ? (
            <div className="rounded-2xl border border-line bg-cream/40 p-4">
              <IngredientForm onDone={() => setMode(null)} />
            </div>
          ) : null}

          {ingredients.map((ing) => {
            const low = isLowStock(ing, settings.low_stock_threshold);
            const unitCost = ingredientUnitCost(ing);
            const openMode = mode && mode.type !== "new" && mode.id === ing.id ? mode : null;
            return (
              <div key={ing.id} className="rounded-2xl bg-white ring-1 ring-line">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-[220px]">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {ing.name}
                      {ing.is_packaging ? <Badge tone="bg-amber-50 text-amber-800 ring-amber-200">Empaque</Badge> : null}
                      {low ? <Badge tone="bg-rose-50 text-rose-800 ring-rose-200">Stock bajo</Badge> : null}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Existencias: {formatQuantity(ing.stock_base, ing.base_unit)} · Costo {formatCOP(unitCost)}/{unitLabel(ing.base_unit)} · Compra: {ing.purchase_unit || "—"} {formatCOP(ing.purchase_price)} por {formatQuantity(ing.purchase_content, ing.base_unit)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="block text-[0.7rem] uppercase tracking-wide text-ink-muted">Valor</span>
                    <span className="font-semibold">{formatCOP(ing.stock_base * unitCost)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={adminBtnOutline} onClick={() => setMode(openMode?.type === "purchase" ? null : { type: "purchase", id: ing.id })}>Registrar compra</button>
                    <button type="button" className={adminBtnOutline} onClick={() => setMode(openMode?.type === "adjust" ? null : { type: "adjust", id: ing.id })}>Ajustar</button>
                    <button type="button" className={adminBtnOutline} onClick={() => setMode(openMode?.type === "edit" ? null : { type: "edit", id: ing.id })}>Editar</button>
                  </div>
                </div>
                {openMode && active ? (
                  <div className="border-t border-line p-4">
                    {openMode.type === "edit" ? <IngredientForm initial={active} onDone={() => setMode(null)} /> : null}
                    {openMode.type === "purchase" ? <PurchaseForm ingredient={active} onDone={() => setMode(null)} /> : null}
                    {openMode.type === "adjust" ? <AdjustForm ingredient={active} onDone={() => setMode(null)} /> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Movimientos recientes">
        {movements.length === 0 ? (
          <p className="text-sm text-ink-muted">Los movimientos aparecen al registrar compras, ajustes o producciones.</p>
        ) : (
          <Table head={["Fecha", "Movimiento", "Cantidad", "Costo", "Stock después", "Nota"]}>
            {movements.slice(0, 60).map((m) => {
              const name = m.ingredient?.name ?? byId.get(m.ingredient_id)?.name ?? "Ingrediente";
              const unit = m.ingredient?.base_unit ?? byId.get(m.ingredient_id)?.base_unit;
              const positive = m.quantity_base >= 0;
              return (
                <tr key={m.id} className="align-top">
                  <td className="px-4 py-3 text-xs text-ink-muted">{new Date(m.created_at).toLocaleDateString("es-CO")}</td>
                  <td className="px-4 py-3"><Badge tone={KIND_TONE[m.kind]}>{MOVEMENT_LABELS[m.kind]}</Badge></td>
                  <td className={`px-4 py-3 font-medium ${positive ? "text-emerald-700" : "text-rose-700"}`}>{positive ? "+" : ""}{formatQuantity(m.quantity_base, unit)}</td>
                  <td className="px-4 py-3">{formatCOP(m.total_cost)}</td>
                  <td className="px-4 py-3">{formatQuantity(m.stock_after, unit)}</td>
                  <td className="px-4 py-3 text-xs text-ink-muted">{name} · {m.note || "—"}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </div>
  );
}

function MiniStat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${tone ?? ""}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}

function IngredientForm({ initial, onDone }: { initial?: Ingredient; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [v, setV] = useState({
    name: initial?.name ?? "",
    base_unit: (initial?.base_unit ?? "g") as IngredientUnit,
    purchase_unit: initial?.purchase_unit ?? "",
    purchase_content: initial?.purchase_content ?? 1000,
    purchase_price: initial?.purchase_price ?? 0,
    low_stock_base: initial?.low_stock_base ?? 0,
    is_packaging: initial?.is_packaging ?? false,
    notes: initial?.notes ?? "",
    initial_stock: 0,
  });
  const unitCost = v.purchase_content > 0 ? v.purchase_price / v.purchase_content : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre" className="sm:col-span-2">
        <input className="field" value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Ej. Harina de trigo" />
      </Field>
      <SelectField label="Unidad base" value={v.base_unit} onChange={(x) => setV({ ...v, base_unit: x as IngredientUnit })} options={UNIT_OPTIONS} help="Todas las recetas usarán esta unidad." />
      <Field label="Unidad de compra">
        <input className="field" value={v.purchase_unit} maxLength={40} onChange={(e) => setV({ ...v, purchase_unit: e.target.value })} placeholder="Ej. kg, libra, caja" />
      </Field>
      <NumField label={`Contenido por compra (${unitLabel(v.base_unit)})`} value={v.purchase_content} min={0.001} onChange={(x) => setV({ ...v, purchase_content: x })} help={`Ej. 1000 si compras 1 kg en ${unitLabel(v.base_unit)}.`} />
      <NumField label="Precio de compra (COP)" value={v.purchase_price} onChange={(x) => setV({ ...v, purchase_price: x })} suffix="$" help={`Costo por ${unitLabel(v.base_unit)}: ${formatCOP(unitCost)}`} />
      <NumField label="Alerta de stock bajo" value={v.low_stock_base} onChange={(x) => setV({ ...v, low_stock_base: x })} suffix={unitLabel(v.base_unit)} help="0 = usar el umbral global de Configuración." />
      {!initial ? <NumField label="Inventario inicial" value={v.initial_stock} onChange={(x) => setV({ ...v, initial_stock: x })} suffix={unitLabel(v.base_unit)} help="Se registra como movimiento inicial." /> : null}
      <div className="flex items-center sm:col-span-2"><CheckLine label="Es un empaque (caja, bolsa, lazo…)" checked={v.is_packaging} onChange={(x) => setV({ ...v, is_packaging: x })} /></div>
      <Field label="Notas" className="sm:col-span-2">
        <textarea className="field" rows={2} maxLength={600} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </Field>
      {msg ? <div className="sm:col-span-2"><FormMessage ok={msg.ok} text={msg.text} /></div> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="button"
          className={adminBtn}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveIngredientAction({ id: initial?.id, ...v, initial_stock: initial ? undefined : v.initial_stock });
              if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
              router.refresh();
              onDone();
            })
          }
        >
          {pending ? "Guardando…" : "Guardar ingrediente"}
        </button>
        {initial ? (
          <button
            type="button"
            className={adminBtnDanger}
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!confirm(`¿Eliminar «${initial.name}»? Solo es posible si no se usa en recetas ni tiene movimientos.`)) return;
                const r = await deleteIngredientAction(initial.id);
                if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
                router.refresh();
                onDone();
              })
            }
          >
            Eliminar
          </button>
        ) : null}
      </div>
    </div>
  );
}

function PurchaseForm({ ingredient, onDone }: { ingredient: Ingredient; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [content, setContent] = useState(ingredient.purchase_content);
  const [price, setPrice] = useState(ingredient.purchase_price);
  const [unit, setUnit] = useState(ingredient.purchase_unit);
  const [note, setNote] = useState("");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <p className="text-sm text-ink-muted sm:col-span-2">
        Compra de <strong>{ingredient.name}</strong>. Existencias actuales: {formatQuantity(ingredient.stock_base, ingredient.base_unit)}. Se sumará la cantidad comprada.
      </p>
      <NumField label={`Cantidad comprada (${unitLabel(ingredient.base_unit)})`} value={content} min={0.001} onChange={setContent} />
      <NumField label="Precio pagado (COP)" value={price} onChange={setPrice} suffix="$" help={`Nuevo costo por ${unitLabel(ingredient.base_unit)}: ${formatCOP(content > 0 ? price / content : 0)}`} />
      <Field label="Unidad de compra">
        <input className="field" value={unit} maxLength={40} onChange={(e) => setUnit(e.target.value)} placeholder="kg, libra, caja…" />
      </Field>
      <Field label="Nota (opcional)">
        <input className="field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Proveedor, factura…" />
      </Field>
      {msg ? <div className="sm:col-span-2"><FormMessage ok={msg.ok} text={msg.text} /></div> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="button"
          className={adminBtn}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await registerPurchaseAction({ ingredient_id: ingredient.id, purchase_content: content, purchase_price: price, purchase_unit: unit, note });
              if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
              router.refresh();
              onDone();
            })
          }
        >
          {pending ? "Registrando…" : "Registrar compra"}
        </button>
        <button type="button" className={adminBtnOutline} disabled={pending} onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}

function AdjustForm({ ingredient, onDone }: { ingredient: Ingredient; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [stock, setStock] = useState(ingredient.stock_base);
  const [note, setNote] = useState("");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <p className="text-sm text-ink-muted sm:col-span-2">
        Escribe la existencia real contada de <strong>{ingredient.name}</strong>. Actual: {formatQuantity(ingredient.stock_base, ingredient.base_unit)}. La diferencia queda en el historial.
      </p>
      <NumField label={`Existencia real (${unitLabel(ingredient.base_unit)})`} value={stock} onChange={setStock} />
      <Field label="Motivo">
        <input className="field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Conteo físico, merma, corrección…" />
      </Field>
      {msg ? <div className="sm:col-span-2"><FormMessage ok={msg.ok} text={msg.text} /></div> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="button"
          className={adminBtn}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await adjustStockAction({ ingredient_id: ingredient.id, stock_base: stock, note });
              if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Error" });
              router.refresh();
              onDone();
            })
          }
        >
          {pending ? "Ajustando…" : "Guardar ajuste"}
        </button>
        <button type="button" className={adminBtnOutline} disabled={pending} onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}
