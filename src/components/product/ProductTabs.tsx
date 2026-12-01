"use client";
import { useState, type ReactNode } from "react";

/** Pestañas de la referencia: títulos pequeños en mayúsculas con subrayado dorado en la activa. */
export function ProductTabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <div>
      <div role="tablist" aria-label="Información del producto" className="flex flex-wrap gap-x-8 border-b border-blush">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={t.id === active} aria-controls={`panel-${t.id}`} onClick={() => setActive(t.id)} className={`relative pb-3 font-sans text-[17px] font-bold transition-colors ${t.id === active ? "text-gold-deep" : "text-chocolate/70 hover:text-chocolate"}`}>
            {t.label}
            <span className={`absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-gold transition-transform duration-300 ${t.id === active ? "scale-x-100" : "scale-x-0"}`} />
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} className="pt-5">
          {t.content}
        </div>
      ))}
    </div>
  );
}
