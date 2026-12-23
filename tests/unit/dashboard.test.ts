import { describe, expect, it } from "vitest";
import { addDays, dailySeries, previousPeriod, resolvePeriod, variation } from "@/lib/admin/dashboard";

describe("periodos del panel", () => {
  it("últimos 7 días termina hoy y cubre 7 días", () => {
    const p = resolvePeriod("7", undefined, undefined, "2026-12-23");
    expect(p).toMatchObject({ from: "2026-12-17", to: "2026-12-23", days: 7 });
    expect(previousPeriod(p)).toEqual({ from: "2026-12-10", to: "2026-12-16" });
  });
  it("hoy es un solo día y el valor desconocido cae en 30 días", () => {
    expect(resolvePeriod("hoy", undefined, undefined, "2026-12-23").days).toBe(1);
    expect(resolvePeriod("xyz", undefined, undefined, "2026-12-23").days).toBe(30);
  });
  it("personalizado se ordena, no pasa de hoy y rechaza fechas inválidas", () => {
    const p = resolvePeriod("personalizado", "2026-12-20", "2026-12-10", "2026-12-23");
    expect(p).toMatchObject({ from: "2026-12-10", to: "2026-12-20", days: 11 });
    expect(resolvePeriod("personalizado", "2026-12-20", "2027-05-01", "2026-12-23").to).toBe("2026-12-23");
    expect(resolvePeriod("personalizado", "no", "fecha", "2026-12-23").key).toBe("30");
  });
  it("variación solo con base comparable", () => {
    expect(variation(150, 100)).toBe(50);
    expect(variation(50, 100)).toBe(-50);
    expect(variation(10, 0)).toBeNull();
  });
  it("la serie diaria rellena los días vacíos y excluye cancelados de las ventas", () => {
    const s = dailySeries([
      { created_at: "2026-12-21T15:00:00Z", total: 1000, status: "entregado" },
      { created_at: "2026-12-21T16:00:00Z", total: 500, status: "cancelado" },
    ], "2026-12-20", "2026-12-22");
    expect(s).toEqual([{ day: "2026-12-20", total: 0, orders: 0 }, { day: "2026-12-21", total: 1000, orders: 2 }, { day: "2026-12-22", total: 0, orders: 0 }]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
