"use client";
import type { ReactNode } from "react";
import { NumberInput } from "../NumberInput";

export function Field({ label, help, children, className = "" }: { label: string; help?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {help ? <span className="field-help block">{help}</span> : null}
    </label>
  );
}

export function NumField({
  label,
  value,
  onChange,
  help,
  min = 0,
  step = "any",
  suffix,
  disabled,
  className = "",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  help?: ReactNode;
  min?: number;
  step?: number | "any";
  suffix?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      <div className="relative">
        <NumberInput
          className={`field ${suffix ? "pr-12" : ""}`}
          value={Number.isFinite(value) ? value : 0}
          min={min}
          step={step}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
        />
        {suffix ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-muted">{suffix}</span> : null}
      </div>
      {help ? <span className="field-help block">{help}</span> : null}
    </label>
  );
}

export function NullableNumField({
  label,
  value,
  onChange,
  help,
  placeholder,
  min = 0,
  className = "",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  help?: ReactNode;
  placeholder?: string;
  min?: number;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      <NumberInput
        className="field"
        value={value ?? ""}
        min={min}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
      {help ? <span className="field-help block">{help}</span> : null}
    </label>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  help,
  className = "",
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  help?: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      <select className="field" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {help ? <span className="field-help block">{help}</span> : null}
    </label>
  );
}

export function CheckLine({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--brand-chocolate)]" /> {label}
    </label>
  );
}

export function FormMessage({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p role={ok ? "status" : "alert"} className={`rounded-xl p-3 text-sm ${ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
      {text}
    </p>
  );
}

export function Note({ children, tone = "cream" }: { children: ReactNode; tone?: "cream" | "amber" | "rose" }) {
  const tones = {
    cream: "bg-cream text-ink-soft",
    amber: "bg-amber-50 text-amber-900",
    rose: "bg-rose-50 text-rose-800",
  };
  return <p className={`rounded-xl p-3 text-sm ${tones[tone]}`}>{children}</p>;
}
