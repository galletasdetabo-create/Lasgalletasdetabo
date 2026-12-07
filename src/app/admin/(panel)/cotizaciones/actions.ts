"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { logActivity, requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { getAdminSettings } from "@/lib/admin/settings";
import { recipeCost, quoteMath } from "@/lib/cotizador/calc";
import { bogotaDate } from "@/lib/format";
import type { Ingredient, Recipe } from "@/lib/cotizador/types";

const PATH = "/admin/cotizaciones";
const s = (max: number) => z.string().trim().max(max);
const money = z.number().int("Debe ser un entero en COP").min(0).max(1_000_000_000);
const qty = z.number().min(0).max(1_000_000_000);
const unit = z.enum(["g", "ml", "unidad"]);
const rounding = z.enum(["none", "up_100", "up_500", "up_1000"]);

const ingredientSchema = z.object({
  id: z.uuid().optional(),
  name: s(120).min(1, "Escribe el nombre del ingrediente"),
  base_unit: unit,
  purchase_unit: s(40),
  purchase_content: z.number().positive("La cantidad de la compra debe ser mayor a cero").max(1_000_000_000),
  purchase_price: money,
  low_stock_base: qty,
  is_packaging: z.boolean(),
  notes: s(600),
  initial_stock: qty.optional(),
});

const purchaseSchema = z.object({
  ingredient_id: z.uuid(),
  purchase_content: z.number().positive("La cantidad debe ser mayor a cero").max(1_000_000_000),
  purchase_price: money,
  purchase_unit: s(40),
  note: s(300),
});

const adjustSchema = z.object({ ingredient_id: z.uuid(), stock_base: qty, note: s(300) });

const recipeSchema = z.object({
  id: z.uuid().optional(),
  name: s(140).min(1, "Escribe el nombre de la receta"),
  description: s(1200),
  product_id: z.uuid().nullable().optional(),
  prep_minutes: z.number().min(0).max(100_000),
  packaging_per_unit: money.nullable(),
  other_per_unit: money.nullable(),
  is_active: z.boolean(),
  items: z
    .array(z.object({ ingredient_id: z.uuid(), quantity_base: z.number().positive().max(1_000_000_000) }))
    .min(1, "Agrega al menos un ingrediente"),
});

const QUOTE_STATUS_EDITABLE = ["borrador", "enviada", "aceptada", "rechazada", "vencida"] as const;

const quoteSchema = z.object({
  recipe_id: z.uuid("Selecciona una receta"),
  quantity: z.number().int().min(1, "La cantidad debe ser al menos 1").max(100_000),
  margin_percent: z.number().min(0).max(99.9),
  delivery_fee: money,
  extra_costs: money,
  manual_unit_price: money.nullable(),
  rounding,
  customer_name: s(140),
  customer_contact: s(140),
  notes: s(1200),
  validity_days: z.number().int().min(0).max(365),
});

const productionSchema = z.object({
  recipe_id: z.uuid("Selecciona una receta"),
  quantity: z.number().int().min(1, "La cantidad debe ser al menos 1").max(100_000),
  unit_sale_price: money,
  customer_ref: s(140),
  notes: s(1200),
  quote_id: z.uuid().nullable().optional(),
});

function issue(error: z.ZodError) {
  const i = error.issues[0];
  return `${i.path.join(" › ") || "Datos"}: ${i.message}`;
}

function friendly(message: string): string {
  if (message.includes("FORBIDDEN")) return "No tienes permisos para esta operación.";
  if (message.includes("INSUFFICIENT_STOCK:")) {
    return `No hay inventario suficiente de ${message.split("INSUFFICIENT_STOCK:")[1] ?? "un ingrediente"}. Registra una compra o ajusta el stock.`;
  }
  if (message.includes("RECIPE_EMPTY")) return "La receta no tiene ingredientes.";
  if (message.includes("RECIPE_NOT_FOUND")) return "La receta ya no existe.";
  if (message.includes("INGREDIENT_NOT_FOUND")) return "El ingrediente ya no existe.";
  if (message.includes("DUPLICATE_INGREDIENT")) return "Hay un ingrediente repetido en la receta.";
  if (message.includes("NAME_REQUIRED")) return "El nombre es obligatorio.";
  if (message.includes("INVALID_QUANTITY")) return "Hay una cantidad inválida.";
  if (message.includes("INVALID_ITEMS")) return "Los ingredientes de la receta no son válidos.";
  if (message.includes("INVALID_STOCK")) return "El stock debe ser un valor positivo.";
  if (message.includes("QUOTE_ALREADY_CONVERTED")) return "Esta cotización ya se convirtió en producción.";
  if (message.includes("QUOTE_NOT_FOUND")) return "La cotización ya no existe.";
  if (message.includes("ALREADY_CANCELLED")) return "Esta producción ya estaba anulada.";
  if (message.includes("REASON_REQUIRED")) return "Escribe el motivo de la anulación (mínimo 3 caracteres).";
  if (message.includes("PRODUCTION_NOT_FOUND")) return "La producción ya no existe.";
  if (message.includes("duplicate key") || message.includes("23505")) return "Ya existe un registro con ese nombre.";
  if (message.includes("foreign key") || message.includes("23503")) {
    return "No se puede completar: el registro está en uso.";
  }
  return message;
}

const fail = (error: string) => ({ ok: false as const, error });

export async function saveIngredientAction(input: unknown) {
  const user = await requireStaff();
  const parsed = ingredientSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const v = parsed.data;
  const db = await createSessionClient();
  const row = {
    name: v.name,
    base_unit: v.base_unit,
    purchase_unit: v.purchase_unit,
    purchase_content: v.purchase_content,
    purchase_price: v.purchase_price,
    low_stock_base: v.low_stock_base,
    is_packaging: v.is_packaging,
    notes: v.notes,
  };

  if (v.id) {
    const { error } = await db.from("ingredients").update(row).eq("id", v.id);
    if (error) return fail(friendly(error.message));
    await logActivity(user, "actualizó ingrediente", "cotizador", v.id, { name: v.name });
  } else {
    const { data, error } = await db.from("ingredients").insert({ ...row, stock_base: 0, created_by: user.id }).select("id").single();
    if (error || !data) return fail(friendly(error?.message ?? "No se pudo crear el ingrediente."));
    if (v.initial_stock && v.initial_stock > 0) {
      const { error: stockError } = await db.rpc("cotizador_adjust_stock", {
        p: { ingredient_id: data.id, stock_base: v.initial_stock, note: "Inventario inicial" },
      });
      if (stockError) return fail(`El ingrediente se creó, pero el inventario inicial falló: ${friendly(stockError.message)}`);
    }
    await logActivity(user, "creó ingrediente", "cotizador", data.id, { name: v.name });
  }

  revalidatePath(PATH);
  return { ok: true as const };
}

export async function deleteIngredientAction(id: string) {
  const user = await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Ingrediente inválido.");
  const db = await createSessionClient();
  const { error } = await db.from("ingredients").delete().eq("id", parsed.data);
  if (error) {
    return fail("No se puede eliminar: lo usa una receta o tiene movimientos de inventario. Puedes dejarlo sin stock o renombrarlo.");
  }
  await logActivity(user, "eliminó ingrediente", "cotizador", parsed.data);
  revalidatePath(PATH);
  return { ok: true as const };
}

export async function registerPurchaseAction(input: unknown) {
  const user = await requireStaff();
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const db = await createSessionClient();
  const { data, error } = await db.rpc("cotizador_register_purchase", { p: parsed.data });
  if (error) return fail(friendly(error.message));
  await logActivity(user, "registró compra", "cotizador", parsed.data.ingredient_id, {
    quantity: parsed.data.purchase_content,
    price: parsed.data.purchase_price,
  });
  revalidatePath(PATH);
  return { ok: true as const, result: data };
}

export async function adjustStockAction(input: unknown) {
  const user = await requireStaff();
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const db = await createSessionClient();
  const { data, error } = await db.rpc("cotizador_adjust_stock", { p: parsed.data });
  if (error) return fail(friendly(error.message));
  await logActivity(user, "ajustó inventario", "cotizador", parsed.data.ingredient_id, {
    stock: parsed.data.stock_base,
  });
  revalidatePath(PATH);
  return { ok: true as const, result: data };
}

export async function saveRecipeAction(input: unknown) {
  const user = await requireStaff();
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const v = parsed.data;
  const db = await createSessionClient();
  const { data, error } = await db.rpc("cotizador_save_recipe", {
    p: {
      id: v.id ?? null,
      name: v.name,
      description: v.description,
      product_id: v.product_id ?? null,
      prep_minutes: v.prep_minutes,
      packaging_per_unit: v.packaging_per_unit,
      other_per_unit: v.other_per_unit,
      is_active: v.is_active,
      items: v.items,
    },
  });
  if (error) return fail(friendly(error.message));
  await logActivity(user, v.id ? "actualizó receta" : "creó receta", "cotizador", String(data), { name: v.name });
  revalidatePath(PATH);
  return { ok: true as const, id: String(data) };
}

export async function deleteRecipeAction(id: string) {
  const user = await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Receta inválida.");
  const db = await createSessionClient();
  const { error } = await db.from("recipes").delete().eq("id", parsed.data);
  if (error) return fail(friendly(error.message));
  await logActivity(user, "eliminó receta", "cotizador", parsed.data);
  revalidatePath(PATH);
  return { ok: true as const };
}

export async function saveQuoteAction(input: unknown) {
  const user = await requireStaff();
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const v = parsed.data;
  const db = await createSessionClient();
  const { data: recipeRow, error: recipeError } = await db
    .from("recipes")
    .select("*, items:recipe_items(*, ingredient:ingredients(*))")
    .eq("id", v.recipe_id)
    .maybeSingle();
  if (recipeError) return fail(friendly(recipeError.message));
  if (!recipeRow) return fail("La receta seleccionada ya no existe.");

  const recipe = recipeRow as unknown as Recipe;
  const settings = await getAdminSettings();
  const map = new Map<string, Ingredient>();
  for (const item of recipe.items ?? []) if (item.ingredient) map.set(item.ingredient_id, item.ingredient);
  const cost = recipeCost(recipe, map, settings.cotizador);
  const math = quoteMath({
    costPerUnit: cost.costPerUnit,
    quantity: v.quantity,
    marginPercent: v.margin_percent,
    deliveryFee: v.delivery_fee,
    extraCosts: v.extra_costs,
    manualUnitPrice: v.manual_unit_price,
    rounding: v.rounding,
  });

  const snapshot = {
    ingredients: cost.lines.map((line) => ({
      ingredient_id: line.ingredientId,
      name: line.name,
      base_unit: line.baseUnit,
      quantity_base: line.quantityBase,
      required_base: line.quantityBase * v.quantity,
      unit_cost: Math.round(line.unitCost * 10000) / 10000,
      line_cost: Math.round(line.lineCost),
      is_packaging: line.isPackaging,
    })),
    ingredients_cost_per_unit: Math.round(cost.ingredientsCostPerUnit * 100) / 100,
    labor_per_unit: Math.round(cost.laborPerUnit),
    packaging_per_unit: Math.round(cost.packagingPerUnit),
    services_per_unit: Math.round(cost.servicesPerUnit),
    other_per_unit: Math.round(cost.otherPerUnit),
    fixed_per_unit: Math.round(cost.fixedPerUnit),
    cost_per_unit: Math.round(cost.costPerUnit),
    total_cost: math.totalCost,
  };

  const { data, error } = await db
    .from("quotes")
    .insert({
      recipe_id: recipe.id,
      recipe_name: recipe.name,
      product_id: recipe.product_id,
      quantity: v.quantity,
      margin_percent: v.margin_percent,
      delivery_fee: v.delivery_fee,
      extra_costs: v.extra_costs,
      manual_unit_price: v.manual_unit_price,
      unit_price: math.finalUnitPrice,
      total_sale: math.totalSale,
      total_cost: math.totalCost,
      profit: math.profit,
      real_margin: math.realMargin === null ? null : Math.round(math.realMargin * 100) / 100,
      rounding: v.rounding,
      snapshot,
      status: "borrador",
      customer_name: v.customer_name,
      customer_contact: v.customer_contact,
      notes: v.notes,
      valid_until: v.validity_days > 0 ? bogotaDate(v.validity_days) : null,
      created_by: user.id,
    })
    .select("id,number")
    .single();
  if (error || !data) return fail(friendly(error?.message ?? "No se pudo guardar la cotización."));

  await logActivity(user, "creó cotización", "cotizador", data.id, { number: data.number, total: math.totalSale });
  revalidatePath(PATH);
  return { ok: true as const, id: data.id, number: data.number };
}

export async function updateQuoteStatusAction(input: unknown) {
  const user = await requireStaff();
  const parsed = z.object({ id: z.uuid(), status: z.enum(QUOTE_STATUS_EDITABLE) }).safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const db = await createSessionClient();
  const { data: quote } = await db.from("quotes").select("status,number").eq("id", parsed.data.id).maybeSingle();
  if (!quote) return fail("La cotización ya no existe.");
  if (quote.status === "convertida") return fail("Una cotización convertida en producción no cambia de estado.");
  const { error } = await db.from("quotes").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return fail(friendly(error.message));
  await logActivity(user, "actualizó cotización", "cotizador", parsed.data.id, {
    number: quote.number,
    status: parsed.data.status,
  });
  revalidatePath(PATH);
  return { ok: true as const };
}

export async function deleteQuoteAction(id: string) {
  const user = await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Cotización inválida.");
  const db = await createSessionClient();
  const { data: quote } = await db.from("quotes").select("converted_production_id,number").eq("id", parsed.data).maybeSingle();
  if (!quote) return fail("La cotización ya no existe.");
  if (quote.converted_production_id) return fail("No se puede eliminar una cotización convertida en producción.");
  const { error } = await db.from("quotes").delete().eq("id", parsed.data);
  if (error) return fail(friendly(error.message));
  await logActivity(user, "eliminó cotización", "cotizador", parsed.data, { number: quote.number });
  revalidatePath(PATH);
  return { ok: true as const };
}

export async function convertQuoteAction(id: string) {
  const user = await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Cotización inválida.");
  const db = await createSessionClient();
  const { data: quote } = await db.from("quotes").select("*").eq("id", parsed.data).maybeSingle();
  if (!quote) return fail("La cotización ya no existe.");
  if (quote.converted_production_id) return fail("Esta cotización ya se convirtió en producción.");
  if (quote.status === "rechazada" || quote.status === "vencida") {
    return fail("No se puede producir una cotización rechazada o vencida.");
  }
  if (!quote.recipe_id) return fail("La receta original ya no existe; crea la producción manualmente.");

  const { data, error } = await db.rpc("cotizador_confirm_production", {
    p: {
      recipe_id: quote.recipe_id,
      quantity: quote.quantity,
      unit_sale_price: quote.unit_price,
      customer_ref: quote.customer_name || quote.number,
      notes: quote.notes,
      quote_id: quote.id,
      idempotency_key: crypto.randomUUID(),
    },
  });
  if (error) return fail(friendly(error.message));
  await logActivity(user, "convirtió cotización en producción", "cotizador", quote.id, {
    number: quote.number,
    production: (data as { number?: string } | null)?.number,
  });
  revalidatePath(PATH);
  return { ok: true as const, result: data };
}

export async function confirmProductionAction(input: unknown) {
  const user = await requireStaff();
  const parsed = productionSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const v = parsed.data;
  const db = await createSessionClient();
  const { data, error } = await db.rpc("cotizador_confirm_production", {
    p: { ...v, quote_id: v.quote_id ?? null, idempotency_key: crypto.randomUUID() },
  });
  if (error) return fail(friendly(error.message));
  await logActivity(user, "confirmó producción", "cotizador", (data as { id?: string } | null)?.id, {
    number: (data as { number?: string } | null)?.number,
    quantity: v.quantity,
  });
  revalidatePath(PATH);
  return { ok: true as const, result: data };
}

export async function cancelProductionAction(input: unknown) {
  const user = await requireStaff();
  const parsed = z.object({ id: z.uuid(), reason: s(300).min(3, "Escribe el motivo de la anulación") }).safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const db = await createSessionClient();
  const { data, error } = await db.rpc("cotizador_cancel_production", {
    p_production_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(friendly(error.message));
  await logActivity(user, "anuló producción", "cotizador", parsed.data.id, { reason: parsed.data.reason });
  revalidatePath(PATH);
  return { ok: true as const, result: data };
}
