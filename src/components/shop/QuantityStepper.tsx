"use client";

interface Props {
  value: number;
  min: number;
  max: number;
  step?: number;
  label: string;
  size?: "sm" | "md";
  onChange: (v: number) => void;
}

/** Selector de cantidad de la referencia: casilla cuadrada con los botones + y − apilados a la derecha. */
export function QuantityStepper({ value, min, max, step = 1, label, size = "md", onChange }: Props) {
  const h = size === "sm" ? "h-[38px]" : "h-[52px]";
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const btn = `flex ${size === "sm" ? "w-8" : "w-11"} items-center justify-center text-[20px] leading-none text-chocolate transition-colors hover:text-gold disabled:opacity-35`;
  return (
    <div className={`inline-flex ${h} items-center rounded-full border border-blush bg-cream/70`} role="group" aria-label={`Cantidad de ${label}`}>
      <button type="button" className={`${btn} h-full`} onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label="Disminuir cantidad">−</button>
      <input
        type="number"
        inputMode="numeric"
        className={`${size === "sm" ? "w-[38px] text-[16px]" : "w-[52px] text-[20px]"} bg-white text-center font-sans font-bold text-chocolate outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${h}`}
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={`Cantidad de ${label}`}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10);
          if (!Number.isNaN(v)) onChange(clamp(v));
        }}
      />
      <button type="button" className={`${btn} h-full`} onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label="Aumentar cantidad">+</button>
    </div>
  );
}
