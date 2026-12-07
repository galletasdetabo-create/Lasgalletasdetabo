import type { CotizadorRounding, CotizadorSettings } from "@/lib/cms/settings";
import type {
  CostLine,
  Ingredient,
  IngredientUnit,
  MovementKind,
  QuoteMath,
  QuoteMathInput,
  QuoteStatus,
  Recipe,
  RecipeCost,
} from "./types";

/** Campos de configuración que afectan los cálculos. */
export type CostSettings = Pick<
  CotizadorSettings,
  | "labor_hour_value"
  | "electricity_per_unit"
  | "gas_per_unit"
  | "water_per_unit"
  | "packaging_cost_per_unit"
  | "other_cost_per_unit"
  | "low_stock_threshold"
  | "default_margin_percent"
  | "default_delivery_fee"
  | "rounding"
  | "quote_validity_days"
>;

type CostableIngredient = Pick<
  Ingredient,
  "id" | "name" | "base_unit" | "purchase_content" | "purchase_price" | "stock_base" | "is_packaging"
>;

export const ROUNDING_OPTIONS: { value: CotizadorRounding; label: string }[] = [
  { value: "none", label: "Sin redondeo" },
  { value: "up_100", label: "Al siguiente $100" },
  { value: "up_500", label: "Al siguiente $500" },
  { value: "up_1000", label: "Al siguiente $1.000" },
];

export function ingredientUnitCost(ing: Pick<CostableIngredient, "purchase_price" | "purchase_content">): number {
  const content = Number(ing.purchase_content) || 0;
  return content > 0 ? (Number(ing.purchase_price) || 0) / content : 0;
}

export function roundMoney(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

export function roundUpTo(value: number, step: number): number {
  if (step <= 1) return Math.ceil(value);
  return Math.ceil((value - 1e-9) / step) * step;
}

export function applyRounding(value: number, rounding: CotizadorRounding): number {
  switch (rounding) {
    case "up_100":
      return roundUpTo(value, 100);
    case "up_500":
      return roundUpTo(value, 500);
    case "up_1000":
      return roundUpTo(value, 1000);
    default:
      return Math.ceil(value);
  }
}

/**
 * Costo de una unidad producida con precios vigentes de los ingredientes.
 * El empaque no se cuenta doble: si la receta ya incluye un ingrediente de
 * empaque, se ignora el costo de empaque configurado.
 */
export function recipeCost(
  recipe: Recipe,
  ingredientsById: ReadonlyMap<string, CostableIngredient>,
  settings: CostSettings,
): RecipeCost {
  const lines: CostLine[] = [];
  for (const item of recipe.items ?? []) {
    const ing = item.ingredient ?? ingredientsById.get(item.ingredient_id);
    if (!ing) continue;
    const quantityBase = Number(item.quantity_base) || 0;
    const unitCost = ingredientUnitCost(ing);
    const lineCost = unitCost * quantityBase;
    lines.push({
      ingredientId: ing.id,
      name: ing.name,
      baseUnit: ing.base_unit,
      quantityBase,
      unitCost,
      lineCost,
      isPackaging: ing.is_packaging,
      stockBase: Number(ing.stock_base) || 0,
    });
  }

  const ingredientsCostPerUnit = lines.reduce((sum, line) => sum + line.lineCost, 0);
  const hasPackagingIngredient = lines.some((line) => line.isPackaging);
  const laborPerUnit = (Number(settings.labor_hour_value) || 0) / 60 * (Number(recipe.prep_minutes) || 0);
  const packagingPerUnit = hasPackagingIngredient
    ? 0
    : recipe.packaging_per_unit ?? (Number(settings.packaging_cost_per_unit) || 0);
  const servicesPerUnit =
    (Number(settings.electricity_per_unit) || 0) +
    (Number(settings.gas_per_unit) || 0) +
    (Number(settings.water_per_unit) || 0);
  const otherPerUnit = recipe.other_per_unit ?? (Number(settings.other_cost_per_unit) || 0);
  const fixedPerUnit = laborPerUnit + packagingPerUnit + servicesPerUnit + otherPerUnit;
  const costPerUnit = ingredientsCostPerUnit + fixedPerUnit;

  let maxUnits: number | null = null;
  let limitingIngredient: string | null = null;
  for (const line of lines) {
    if (line.quantityBase <= 0) continue;
    const possible = Math.floor(line.stockBase / line.quantityBase);
    if (maxUnits === null || possible < maxUnits) {
      maxUnits = possible;
      limitingIngredient = line.name;
    }
  }

  return {
    lines,
    ingredientsCostPerUnit,
    laborPerUnit,
    packagingPerUnit,
    servicesPerUnit,
    otherPerUnit,
    fixedPerUnit,
    costPerUnit,
    hasPackagingIngredient,
    maxUnits,
    limitingIngredient,
  };
}

/** Precio de venta con margen sobre la venta (no markup sobre el costo). */
export function quoteMath(input: QuoteMathInput): QuoteMath {
  const quantity = Math.max(0, Math.floor(Number(input.quantity) || 0));
  const costPerUnit = Math.max(0, Number(input.costPerUnit) || 0);
  const deliveryFee = Math.max(0, Math.round(Number(input.deliveryFee) || 0));
  const extraCosts = Math.max(0, Math.round(Number(input.extraCosts) || 0));
  const totalCost = roundMoney(costPerUnit * quantity) + deliveryFee + extraCosts;
  const marginPercent = Math.min(99.9, Math.max(0, Number(input.marginPercent) || 0));
  const recommendedRaw =
    quantity > 0 && marginPercent < 100 ? totalCost / quantity / (1 - marginPercent / 100) : 0;
  const recommendedUnitPrice = Math.max(0, roundMoney(applyRounding(recommendedRaw, input.rounding)));
  const manual = input.manualUnitPrice;
  const usingManualPrice = manual !== null && manual !== undefined && Number.isFinite(manual) && manual > 0;
  const finalUnitPrice = usingManualPrice ? Math.max(0, Math.round(manual)) : recommendedUnitPrice;
  const totalSale = finalUnitPrice * quantity;
  const profit = totalSale - totalCost;
  const realMargin = totalSale > 0 ? (profit / totalSale) * 100 : null;
  return { totalCost, recommendedUnitPrice, finalUnitPrice, totalSale, profit, realMargin, usingManualPrice };
}

/** Unidades que se pueden producir con el inventario actual. */
export function availableUnits(recipe: Recipe, ingredientsById: ReadonlyMap<string, CostableIngredient>): number | null {
  let max: number | null = null;
  for (const item of recipe.items ?? []) {
    const ing = item.ingredient ?? ingredientsById.get(item.ingredient_id);
    if (!ing) continue;
    const qty = Number(item.quantity_base) || 0;
    if (qty <= 0) continue;
    const possible = Math.floor((Number(ing.stock_base) || 0) / qty);
    if (max === null || possible < max) max = possible;
  }
  return max;
}

export function isLowStock(ing: Pick<Ingredient, "stock_base" | "low_stock_base">, globalThreshold: number): boolean {
  const threshold = Number(ing.low_stock_base) > 0 ? Number(ing.low_stock_base) : Number(globalThreshold) || 0;
  return threshold > 0 && Number(ing.stock_base) <= threshold;
}

const quantityFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

export function unitLabel(unit: IngredientUnit): string {
  return unit === "unidad" ? "u" : unit;
}

export function formatQuantity(value: number, unit?: IngredientUnit): string {
  const n = quantityFmt.format(Number(value) || 0);
  return unit ? `${n} ${unitLabel(unit)}` : n;
}

export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  initial: "Inicial",
  purchase: "Compra",
  adjustment: "Ajuste",
  consumption: "Consumo",
  reversal: "Reversión",
};

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  convertida: "Convertida",
};

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 }).format(value)}%`;
}
