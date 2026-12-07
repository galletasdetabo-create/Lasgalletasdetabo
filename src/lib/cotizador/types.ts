import type { CotizadorRounding } from "@/lib/cms/settings";

/** Unidades base admitidas para medir ingredientes. */
export type IngredientUnit = "g" | "ml" | "unidad";
export type MovementKind = "initial" | "purchase" | "adjustment" | "consumption" | "reversal";
export type QuoteStatus = "borrador" | "enviada" | "aceptada" | "rechazada" | "vencida" | "convertida";
export type ProductionStatus = "confirmada" | "anulada";

export interface Ingredient {
  id: string;
  name: string;
  base_unit: IngredientUnit;
  purchase_unit: string;
  purchase_content: number;
  purchase_price: number;
  stock_base: number;
  low_stock_base: number;
  is_packaging: boolean;
  notes: string;
  last_purchase_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IngredientMovement {
  id: number;
  ingredient_id: string;
  kind: MovementKind;
  quantity_base: number;
  unit_cost: number;
  total_cost: number;
  stock_after: number;
  production_id: string | null;
  note: string;
  created_at: string;
  ingredient?: Pick<Ingredient, "id" | "name" | "base_unit"> | null;
}

export interface RecipeItem {
  id: string;
  recipe_id: string;
  ingredient_id: string;
  quantity_base: number;
  ingredient?: Ingredient | null;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  product_id: string | null;
  prep_minutes: number;
  packaging_per_unit: number | null;
  other_per_unit: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  items?: RecipeItem[];
}

export interface QuoteCostSnapshot {
  ingredients: {
    ingredient_id: string;
    name: string;
    base_unit: IngredientUnit;
    quantity_base: number;
    required_base: number;
    unit_cost: number;
    line_cost: number;
    is_packaging: boolean;
  }[];
  ingredients_cost_per_unit: number;
  labor_per_unit: number;
  packaging_per_unit: number;
  services_per_unit: number;
  other_per_unit: number;
  fixed_per_unit: number;
  cost_per_unit: number;
  total_cost: number;
}

export interface Quote {
  id: string;
  number: string;
  recipe_id: string | null;
  recipe_name: string;
  product_id: string | null;
  quantity: number;
  margin_percent: number;
  delivery_fee: number;
  extra_costs: number;
  manual_unit_price: number | null;
  unit_price: number;
  total_sale: number;
  total_cost: number;
  profit: number;
  real_margin: number | null;
  rounding: string;
  snapshot: QuoteCostSnapshot | Record<string, never>;
  status: QuoteStatus;
  customer_name: string;
  customer_contact: string;
  notes: string;
  valid_until: string | null;
  converted_production_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Production {
  id: string;
  number: string;
  recipe_id: string | null;
  product_id: string | null;
  recipe_name: string;
  quantity: number;
  unit_sale_price: number;
  total_sale: number;
  total_cost: number;
  profit: number;
  real_margin: number | null;
  customer_ref: string;
  notes: string;
  status: ProductionStatus;
  snapshot: QuoteCostSnapshot | Record<string, never>;
  quote_id: string | null;
  created_at: string;
  cancelled_at: string | null;
  cancel_reason: string;
}

export interface ProductLite {
  id: string;
  name: string;
  is_active: boolean;
}

export interface CotizadorData {
  ingredients: Ingredient[];
  movements: IngredientMovement[];
  recipes: Recipe[];
  quotes: Quote[];
  productions: Production[];
  products: ProductLite[];
}

export interface CostLine {
  ingredientId: string;
  name: string;
  baseUnit: IngredientUnit;
  quantityBase: number;
  unitCost: number;
  lineCost: number;
  isPackaging: boolean;
  stockBase: number;
}

export interface RecipeCost {
  lines: CostLine[];
  ingredientsCostPerUnit: number;
  laborPerUnit: number;
  packagingPerUnit: number;
  servicesPerUnit: number;
  otherPerUnit: number;
  fixedPerUnit: number;
  costPerUnit: number;
  hasPackagingIngredient: boolean;
  maxUnits: number | null;
  limitingIngredient: string | null;
}

export interface QuoteMathInput {
  costPerUnit: number;
  quantity: number;
  marginPercent: number;
  deliveryFee: number;
  extraCosts: number;
  manualUnitPrice: number | null;
  rounding: CotizadorRounding;
}

export interface QuoteMath {
  totalCost: number;
  recommendedUnitPrice: number;
  finalUnitPrice: number;
  totalSale: number;
  profit: number;
  realMargin: number | null;
  usingManualPrice: boolean;
}
