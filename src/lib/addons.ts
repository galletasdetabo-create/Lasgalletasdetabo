/** Utilidades de los adicionales (catálogo general). Las usan la ficha, la cotización del servidor y las pruebas. */

/** Máximo de unidades de un mismo adicional; el servidor y la base de datos lo vuelven a validar. */
export const MAX_ADDON_QTY = 10;

export const clampQty = (n: unknown): number => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(MAX_ADDON_QTY, Math.max(0, v)) : 0;
};

/** Total de adicionales = suma de (precio por unidad × cantidad). Ignora cantidades en cero o adicionales desconocidos. */
export function addonsTotal(qtys: Record<string, number>, addons: { key: string; price: number }[]): number {
  return addons.reduce((t, a) => t + a.price * clampQty(qtys[a.key]), 0);
}

/** Lista de claves que viaja al carrito y al servidor: cada clave se repite tantas veces como unidades. */
export function expandKeys(qtys: Record<string, number>, addons: { key: string }[]): string[] {
  return addons.flatMap((a) => Array<string>(clampQty(qtys[a.key])).fill(a.key));
}

/** Agrupa los adicionales por categoría conservando el orden de aparición. */
export function groupByCategory<T extends { category: string }>(addons: T[]): { category: string; items: T[] }[] {
  const out: { category: string; items: T[] }[] = [];
  for (const a of addons) {
    const g = out.find((x) => x.category === a.category);
    if (g) g.items.push(a);
    else out.push({ category: a.category, items: [a] });
  }
  return out;
}

/** Texto «Globos en helio ×3» para el carrito y el resumen. */
export const addonLabel = (name: string, qty: number) => (qty > 1 ? `${name} ×${qty}` : name);
