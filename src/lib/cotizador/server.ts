import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import type { CotizadorData, Ingredient, IngredientMovement, Production, ProductLite, Quote, Recipe } from "./types";

/** Carga todos los datos del módulo Cotizaciones para el panel. */
export async function getCotizadorData(): Promise<CotizadorData> {
  const db = await createSessionClient();
  const [ingredients, movements, recipes, quotes, productions, products] = await Promise.all([
    db.from("ingredients").select("*").order("name"),
    db
      .from("ingredient_movements")
      .select("*, ingredient:ingredients(id,name,base_unit)")
      .order("created_at", { ascending: false })
      .limit(150),
    db.from("recipes").select("*, items:recipe_items(*, ingredient:ingredients(*))").order("name"),
    db.from("quotes").select("*").order("created_at", { ascending: false }).limit(200),
    db.from("productions").select("*").order("created_at", { ascending: false }).limit(200),
    db.from("products").select("id,name,is_active").order("name"),
  ]);

  return {
    ingredients: (ingredients.data ?? []) as unknown as Ingredient[],
    movements: (movements.data ?? []) as unknown as IngredientMovement[],
    recipes: (recipes.data ?? []) as unknown as Recipe[],
    quotes: (quotes.data ?? []) as unknown as Quote[],
    productions: (productions.data ?? []) as unknown as Production[],
    products: (products.data ?? []) as unknown as ProductLite[],
  };
}
