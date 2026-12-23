"use client";
import { SettingsForm } from "../SettingsForm";
import { NumField, SelectField, Note } from "./fields";
import { ROUNDING_OPTIONS } from "@/lib/cotizador/calc";
import type { CotizadorRounding, CotizadorSettings } from "@/lib/cms/settings";

export function ConfiguracionTab({ settings }: { settings: CotizadorSettings }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-3xl bg-white p-5 ring-1 ring-line sm:p-6">
        <SettingsForm settingKey="cotizador" initial={settings}>
          {(v, set) => (
            <div className="space-y-6">
              <section className="space-y-4">
                <div>
                  <h3 className="font-serif text-lg">Precios y margen</h3>
                  <p className="text-xs text-ink-muted">Se usan como valores iniciales al crear una cotización. Puedes ajustarlos caso por caso.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <NumField label="Margen por defecto" value={v.default_margin_percent} min={0} step={1} onChange={(x) => set("default_margin_percent", x)} suffix="%" help="Sobre la venta, no sobre el costo." />
                  <SelectField label="Redondeo de precios" value={v.rounding} onChange={(x) => set("rounding", x as CotizadorRounding)} options={ROUNDING_OPTIONS} />
                  <NumField label="Vigencia de la cotización" value={v.quote_validity_days} onChange={(x) => set("quote_validity_days", x)} suffix="días" help="0 = sin fecha de vencimiento." />
                </div>
                <NumField label="Domicilio por defecto" value={v.default_delivery_fee} onChange={(x) => set("default_delivery_fee", x)} suffix="$" help="Se puede cambiar en cada cotización." />
              </section>

              <section className="space-y-4 border-t border-line pt-5">
                <div>
                  <h3 className="font-serif text-lg">Mano de obra y servicios</h3>
                  <p className="text-xs text-ink-muted">Costos indirectos por unidad producida. Déjalos en cero si aún no los conoces; el cotizador te mostrará el costo incompleto.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <NumField label="Valor de una hora de trabajo" value={v.labor_hour_value} onChange={(x) => set("labor_hour_value", x)} suffix="$" />
                  <NumField label="Luz por unidad" value={v.electricity_per_unit} onChange={(x) => set("electricity_per_unit", x)} suffix="$" />
                  <NumField label="Gas por unidad" value={v.gas_per_unit} onChange={(x) => set("gas_per_unit", x)} suffix="$" />
                  <NumField label="Agua por unidad" value={v.water_per_unit} onChange={(x) => set("water_per_unit", x)} suffix="$" />
                </div>
              </section>

              <section className="space-y-4 border-t border-line pt-5">
                <div>
                  <h3 className="font-serif text-lg">Empaque, otros costos e inventario</h3>
                  <p className="text-xs text-ink-muted">Si una receta incluye un ingrediente marcado como empaque, no se suma el empaque configurado aquí.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <NumField label="Empaque por unidad" value={v.packaging_cost_per_unit} onChange={(x) => set("packaging_cost_per_unit", x)} suffix="$" />
                  <NumField label="Otros costos por unidad" value={v.other_cost_per_unit} onChange={(x) => set("other_cost_per_unit", x)} suffix="$" />
                  <NumField label="Umbral global de stock bajo" value={v.low_stock_threshold} onChange={(x) => set("low_stock_threshold", x)} help="Se usa cuando un ingrediente no tiene su propio umbral." />
                </div>
              </section>
            </div>
          )}
        </SettingsForm>
      </div>

      <div className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
        <div className="rounded-3xl bg-cream/70 p-5 ring-1 ring-line">
          <h3 className="font-serif text-lg">Fórmulas del cotizador</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><strong>Mano de obra / unidad</strong> = valor hora ÷ 60 × minutos de preparación.</li>
            <li><strong>Costo / unidad</strong> = ingredientes + mano de obra + empaque + servicios + otros.</li>
            <li><strong>Costo del pedido</strong> = costo / unidad × cantidad + domicilio + extras.</li>
            <li><strong>Precio recomendado</strong> = costo del pedido ÷ cantidad ÷ (1 − margen).</li>
            <li><strong>Ganancia</strong> = venta total − costo total del pedido.</li>
            <li><strong>Margen real</strong> = ganancia ÷ venta total × 100 (se recalcula tras el redondeo).</li>
          </ul>
        </div>
        <Note tone="amber">
          Los valores se guardan en pesos colombianos enteros. El inventario se descuenta únicamente al confirmar una producción; las cotizaciones no reservan stock.
        </Note>
      </div>
    </div>
  );
}
