"use client";
import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { CotizadorSettings } from "@/lib/cms/settings";
import type { CotizadorData } from "@/lib/cotizador/types";
import { CotizadorTab } from "./CotizadorTab";
import { RecetasTab } from "./RecetasTab";
import { IngredientesTab } from "./IngredientesTab";
import { ProduccionTab } from "./ProduccionTab";
import { ConfiguracionTab } from "./ConfiguracionTab";

export type CotizacionesTabKey = "cotizador" | "recetas" | "ingredientes" | "produccion" | "configuracion";

const TABS: { key: CotizacionesTabKey; label: string; icon: IconName }[] = [
  { key: "cotizador", label: "Cotizador", icon: "dollar" },
  { key: "recetas", label: "Recetas", icon: "bowl" },
  { key: "ingredientes", label: "Ingredientes e inventario", icon: "box" },
  { key: "produccion", label: "Pedidos y producción", icon: "bag" },
  { key: "configuracion", label: "Configuración", icon: "settings" },
];

export function CotizacionesModule({ initialTab, data, settings }: { initialTab: CotizacionesTabKey; data: CotizadorData; settings: CotizadorSettings }) {
  const [tab, setTab] = useState<CotizacionesTabKey>(initialTab);

  return (
    <div className="space-y-5">
      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Secciones de cotizaciones">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-current={tab === t.key ? "page" : undefined}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === t.key ? "bg-gold text-white shadow-sm" : "bg-white text-ink ring-1 ring-line hover:bg-cream"}`}
          >
            <Icon name={t.icon} size={16} /> {t.label}
          </button>
        ))}
      </nav>

      {tab === "cotizador" ? <CotizadorTab recipes={data.recipes} ingredients={data.ingredients} settings={settings} /> : null}
      {tab === "recetas" ? <RecetasTab recipes={data.recipes} ingredients={data.ingredients} products={data.products} settings={settings} /> : null}
      {tab === "ingredientes" ? <IngredientesTab ingredients={data.ingredients} movements={data.movements} settings={settings} /> : null}
      {tab === "produccion" ? <ProduccionTab quotes={data.quotes} productions={data.productions} recipes={data.recipes} ingredients={data.ingredients} settings={settings} /> : null}
      {tab === "configuracion" ? <ConfiguracionTab settings={settings} /> : null}
    </div>
  );
}
