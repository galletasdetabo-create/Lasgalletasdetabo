"use client";
import type { ComponentProps } from "react";

/** Campo numérico: al escribir quita los ceros a la izquierda ("05000" → "5000"). */
export function NumberInput({ onChange, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <input
      {...props}
      type="number"
      onChange={(e) => {
        const raw = e.target.value;
        const clean = raw.replace(/^(-?)0+(?=\d)/, "$1");
        if (clean !== raw) e.target.value = clean;
        onChange?.(e);
      }}
    />
  );
}
