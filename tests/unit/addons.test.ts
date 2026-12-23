import { describe, expect, it } from "vitest";
import { MAX_ADDON_QTY, addonLabel, addonsTotal, clampQty, expandKeys, groupByCategory } from "@/lib/addons";

const catalog = [
  { key: "ramillete", name: "Ramillete de rosas", price: 48000, category: "Flores" },
  { key: "helio", name: "Globos en helio", price: 6500, category: "Globos" },
  { key: "burbuja", name: "Globo burbuja", price: 23000, category: "Globos" },
];

describe("adicionales", () => {
  it("calcula el ejemplo del pedido: 65.000 + 2 ramilletes + 3 globos + 1 burbuja = 203.500", () => {
    const qtys = { ramillete: 2, helio: 3, burbuja: 1 };
    expect(addonsTotal(qtys, catalog)).toBe(138500);
    expect(65000 + addonsTotal(qtys, catalog)).toBe(203500);
  });
  it("1, 2, 3 y 5 globos en helio", () => {
    for (const [n, total] of [[1, 6500], [2, 13000], [3, 19500], [5, 32500]]) expect(addonsTotal({ helio: n }, catalog)).toBe(total);
  });
  it("cantidad cero o negativa no suma y se limita a 10", () => {
    expect(addonsTotal({ helio: 0, burbuja: -3 }, catalog)).toBe(0);
    expect(clampQty(-1)).toBe(0);
    expect(clampQty(99)).toBe(MAX_ADDON_QTY);
    expect(clampQty("x")).toBe(0);
    expect(clampQty(2.9)).toBe(2);
  });
  it("ignora adicionales que no están en el catálogo (desactivados o archivados)", () => {
    expect(addonsTotal({ fantasma: 4, helio: 1 }, catalog)).toBe(6500);
    expect(expandKeys({ fantasma: 4, helio: 1 }, catalog)).toEqual(["helio"]);
  });
  it("repite la clave tantas veces como unidades", () => {
    expect(expandKeys({ ramillete: 2, burbuja: 1 }, catalog)).toEqual(["ramillete", "ramillete", "burbuja"]);
  });
  it("agrupa por categoría y arma la etiqueta", () => {
    expect(groupByCategory(catalog).map((g) => [g.category, g.items.length])).toEqual([["Flores", 1], ["Globos", 2]]);
    expect(addonLabel("Globos en helio", 3)).toBe("Globos en helio ×3");
    expect(addonLabel("Globo burbuja", 1)).toBe("Globo burbuja");
  });
});
