import { describe, expect, it } from "vitest";
import {
  applyRounding,
  availableUnits,
  ingredientUnitCost,
  isLowStock,
  quoteMath,
  recipeCost,
  type CostSettings,
} from "@/lib/cotizador/calc";
import type { Ingredient, Recipe } from "@/lib/cotizador/types";

const settings: CostSettings = {
  labor_hour_value: 12000,
  electricity_per_unit: 20,
  gas_per_unit: 10,
  water_per_unit: 5,
  packaging_cost_per_unit: 100,
  other_cost_per_unit: 0,
  low_stock_threshold: 100,
  default_margin_percent: 40,
  default_delivery_fee: 0,
  rounding: "up_100",
  quote_validity_days: 15,
};

function ingredient(over: Partial<Ingredient> = {}): Ingredient {
  return {
    id: "ing-harina",
    name: "Harina",
    base_unit: "g",
    purchase_unit: "kg",
    purchase_content: 1000,
    purchase_price: 5000,
    stock_base: 10000,
    low_stock_base: 0,
    is_packaging: false,
    notes: "",
    last_purchase_at: null,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

function recipe(items: { ingredient: Ingredient; quantity: number }[], over: Partial<Recipe> = {}): Recipe {
  return {
    id: "rec-1",
    name: "Alfajor",
    description: "",
    product_id: null,
    prep_minutes: 3,
    packaging_per_unit: null,
    other_per_unit: null,
    is_active: true,
    created_at: "",
    updated_at: "",
    items: items.map((item, index) => ({
      id: `item-${index}`,
      recipe_id: "rec-1",
      ingredient_id: item.ingredient.id,
      quantity_base: item.quantity,
      ingredient: item.ingredient,
    })),
    ...over,
  };
}

describe("costos de ingredientes", () => {
  it("calcula el costo por unidad base", () => {
    expect(ingredientUnitCost(ingredient())).toBe(5);
    expect(ingredientUnitCost(ingredient({ purchase_content: 0 }))).toBe(0);
  });

  it("valora el inventario disponible", () => {
    const r = recipe([{ ingredient: ingredient(), quantity: 25 }]);
    expect(availableUnits(r, new Map())).toBe(400);
  });
});

describe("costo de la receta", () => {
  it("suma ingredientes, mano de obra, empaque y servicios", () => {
    const harina = ingredient();
    const cost = recipeCost(recipe([{ ingredient: harina, quantity: 25 }]), new Map(), settings);
    expect(cost.ingredientsCostPerUnit).toBe(125);
    expect(cost.laborPerUnit).toBe(600);
    expect(cost.packagingPerUnit).toBe(100);
    expect(cost.servicesPerUnit).toBe(35);
    expect(cost.costPerUnit).toBe(860);
    expect(cost.maxUnits).toBe(400);
    expect(cost.hasPackagingIngredient).toBe(false);
  });

  it("no cuenta el empaque dos veces si está inventariado en la receta", () => {
    const harina = ingredient();
    const caja = ingredient({
      id: "ing-caja",
      name: "Caja",
      base_unit: "unidad",
      purchase_unit: "caja x 10",
      purchase_content: 10,
      purchase_price: 2000,
      stock_base: 30,
      is_packaging: true,
    });
    const r = recipe(
      [
        { ingredient: harina, quantity: 25 },
        { ingredient: caja, quantity: 1 },
      ],
      { packaging_per_unit: 500 },
    );
    const cost = recipeCost(r, new Map(), settings);
    expect(cost.hasPackagingIngredient).toBe(true);
    expect(cost.packagingPerUnit).toBe(0);
    expect(cost.ingredientsCostPerUnit).toBe(325);
    expect(cost.costPerUnit).toBe(960);
    expect(cost.maxUnits).toBe(30);
    expect(cost.limitingIngredient).toBe("Caja");
  });

  it("respeta el empaque propio de la receta cuando no hay empaque inventariado", () => {
    const r = recipe([{ ingredient: ingredient(), quantity: 25 }], { packaging_per_unit: 250 });
    expect(recipeCost(r, new Map(), settings).packagingPerUnit).toBe(250);
  });
});

describe("precio de venta", () => {
  it("aplica margen sobre la venta y redondea hacia arriba", () => {
    const math = quoteMath({
      costPerUnit: 860,
      quantity: 10,
      marginPercent: 40,
      deliveryFee: 0,
      extraCosts: 0,
      manualUnitPrice: null,
      rounding: "up_100",
    });
    expect(math.totalCost).toBe(8600);
    expect(math.recommendedUnitPrice).toBe(1500);
    expect(math.totalSale).toBe(15000);
    expect(math.profit).toBe(6400);
    expect(math.realMargin).toBeCloseTo(42.67, 1);
    expect(math.usingManualPrice).toBe(false);
  });

  it("sin redondeo usa el siguiente peso entero", () => {
    const math = quoteMath({
      costPerUnit: 860,
      quantity: 10,
      marginPercent: 40,
      deliveryFee: 0,
      extraCosts: 0,
      manualUnitPrice: null,
      rounding: "none",
    });
    expect(math.recommendedUnitPrice).toBe(1434);
  });

  it("incluye domicilio y extras en el costo del pedido", () => {
    const math = quoteMath({
      costPerUnit: 860,
      quantity: 10,
      marginPercent: 40,
      deliveryFee: 5000,
      extraCosts: 1000,
      manualUnitPrice: null,
      rounding: "up_100",
    });
    expect(math.totalCost).toBe(14600);
    expect(math.recommendedUnitPrice).toBe(2500);
    expect(math.profit).toBe(10400);
  });

  it("usa el precio manual y recalcula el margen real", () => {
    const math = quoteMath({
      costPerUnit: 860,
      quantity: 10,
      marginPercent: 40,
      deliveryFee: 0,
      extraCosts: 0,
      manualUnitPrice: 2000,
      rounding: "up_100",
    });
    expect(math.finalUnitPrice).toBe(2000);
    expect(math.totalSale).toBe(20000);
    expect(math.profit).toBe(11400);
    expect(math.realMargin).toBeCloseTo(57, 5);
    expect(math.usingManualPrice).toBe(true);
  });

  it("ignora precios manuales en cero o inválidos", () => {
    const zero = quoteMath({ costPerUnit: 860, quantity: 10, marginPercent: 40, deliveryFee: 0, extraCosts: 0, manualUnitPrice: 0, rounding: "up_100" });
    expect(zero.usingManualPrice).toBe(false);
    expect(zero.finalUnitPrice).toBe(1500);
  });

  it("no divide por cero con cantidad cero", () => {
    const math = quoteMath({ costPerUnit: 860, quantity: 0, marginPercent: 40, deliveryFee: 0, extraCosts: 0, manualUnitPrice: null, rounding: "up_100" });
    expect(math.totalCost).toBe(0);
    expect(math.totalSale).toBe(0);
    expect(math.realMargin).toBeNull();
  });
});

describe("redondeo y stock bajo", () => {
  it("sube al múltiplo siguiente", () => {
    expect(applyRounding(1401, "up_100")).toBe(1500);
    expect(applyRounding(1401, "up_500")).toBe(1500);
    expect(applyRounding(1401, "up_1000")).toBe(2000);
    expect(applyRounding(1434.2, "none")).toBe(1435);
  });

  it("usa el umbral propio y cae al global", () => {
    expect(isLowStock({ stock_base: 50, low_stock_base: 100 }, 10)).toBe(true);
    expect(isLowStock({ stock_base: 50, low_stock_base: 0 }, 100)).toBe(true);
    expect(isLowStock({ stock_base: 500, low_stock_base: 0 }, 100)).toBe(false);
    expect(isLowStock({ stock_base: 0, low_stock_base: 0 }, 0)).toBe(false);
  });
});
