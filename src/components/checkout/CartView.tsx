"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { cart, useCart } from "@/lib/cart/store";
import { formatCOP } from "@/lib/format";
import { useQuote } from "./useQuote";
import { orderWhatsAppUrl } from "@/lib/cart/whatsapp";

export function CartView({ whatsapp }: { whatsapp?: string | null }) {
  const { items, coupon } = useCart();
  const [code, setCode] = useState(coupon);
  const { quote, loading } = useQuote(items, coupon, null);

  if (!items.length) {
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border border-blush bg-cream/70 p-10 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cream text-rose-deep"><Icon name="bag" size={26} /></span>
        <h2 className="mt-5 text-2xl">Tu carrito está vacío</h2>
        <p className="mt-2 text-ink-soft">Descubre nuestras galletas personalizadas y alfajores artesanales.</p>
        <Link href="/tienda" className="btn mt-7">Ir a la tienda</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div>
        <ul className="divide-y divide-blush rounded-[24px] border border-blush bg-white px-4 sm:px-6">
          {items.map((it, idx) => {
            const line = quote?.lines[idx];
            return (
              <li key={it.id} className="flex gap-3 py-4 sm:gap-4">
                <Link href={`/producto/${it.slug}`} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-blush">
                  {it.image ? <Image src={it.image} alt={it.name} fill sizes="80px" className="object-cover" /> : null}
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/producto/${it.slug}`} className="font-serif text-[17px] font-semibold text-chocolate hover:text-gold">{it.name}</Link>
                      {it.variantName ? <p className="text-sm text-ink-muted">{it.variantName}</p> : null}
                    </div>
                    <button type="button" onClick={() => cart.remove(it.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-cream hover:text-rose-deep" aria-label={`Eliminar ${it.name} del carrito`}>
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                  {it.details.length ? (
                    <dl className="mt-1 line-clamp-2 text-xs text-ink-muted">
                      {it.details.map((d) => (
                        <div key={d.key} className="contents"><dt className="text-ink-muted">{d.label}:</dt><dd className="break-words">{d.value}</dd></div>
                      ))}
                    </dl>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <QuantityStepper size="sm" value={it.quantity} min={it.minQuantity} max={it.maxQuantity} step={it.quantityStep} label={it.name} onChange={(q) => cart.setQuantity(it.id, q)} />
                    <p className="text-sm">
                      <span className="text-ink-muted">{formatCOP(it.unitPrice)} × {it.quantity} = </span>
                      <span className="font-semibold">{formatCOP(it.unitPrice * it.quantity)}</span>
                    </p>
                  </div>
                  {line?.error ? <p className="field-error" role="alert">{line.error}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
        <Link href="/tienda" className="link-underline mt-6 inline-flex items-center gap-2 text-sm text-ink-soft hover:text-rose-deep"><Icon name="arrowLeft" size={16} /> Seguir comprando</Link>
      </div>

      <aside className="h-fit rounded-[24px] border border-blush bg-cream/70 p-5 lg:sticky lg:top-[calc(var(--header-h)+20px)]" aria-labelledby="resumen">
        <h2 id="resumen" className="text-xl">Resumen</h2>
        <details className="mt-4 rounded-2xl border border-blush bg-white/70 px-4 py-2 text-sm" open={!!coupon}>
          <summary className="min-h-9 cursor-pointer list-none py-1.5 font-semibold text-chocolate">¿Tienes un cupón?</summary>
        <form
          className="my-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            cart.setCoupon(code);
          }}
        >
          <label htmlFor="cupon" className="sr-only">Código de cupón</label>
          <input id="cupon" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código de cupón" className="field !min-h-11 uppercase" maxLength={32} />
          <button type="submit" className="btn btn-outline !min-h-11 !px-5">Aplicar</button>
        </form>
        </details>
        {quote?.couponError ? <p className="field-error" role="alert">{quote.couponError}</p> : null}
        {quote?.couponApplied ? <p className="mt-2 flex items-center gap-1 text-xs text-emerald-700"><Icon name="check" size={14} /> Cupón {quote.couponApplied} aplicado <button type="button" className="ml-2 underline" onClick={() => { setCode(""); cart.setCoupon(""); }}>Quitar</button></p> : null}
        <dl className="mt-4 space-y-2 text-sm" aria-busy={loading}>
          <div className="flex justify-between"><dt className="text-ink-soft">Subtotal</dt><dd className="font-medium">{quote ? formatCOP(quote.subtotal) : "…"}</dd></div>
          {quote?.discount ? <div className="flex justify-between text-emerald-700"><dt>Descuento</dt><dd>− {formatCOP(quote.discount)}</dd></div> : null}
          <div className="flex justify-between"><dt className="text-ink-soft">Entrega</dt><dd className="text-ink-muted">Se calcula en el checkout</dd></div>
          <div className="flex justify-between border-t border-blush pt-3 text-base"><dt className="font-semibold">Total estimado</dt><dd className="text-xl font-bold text-chocolate">{quote ? formatCOP(quote.subtotal - quote.discount) : "…"}</dd></div>
        </dl>
        {whatsapp ? (
          <>
            <a href={orderWhatsAppUrl(whatsapp, items, quote ? quote.subtotal - quote.discount : items.reduce((t, i) => t + i.unitPrice * i.quantity, 0))} target="_blank" rel="noopener noreferrer" className={`btn mt-5 w-full ${quote?.hasErrors ? "pointer-events-none opacity-50" : ""}`} aria-disabled={quote?.hasErrors || undefined}>
              <Icon name="whatsapp" size={18} /> Comprar por WhatsApp
            </a>
            <Link href="/checkout" className="mt-3 block text-center text-sm font-semibold text-gold-deep underline underline-offset-4">Prefiero pagar en línea</Link>
          </>
        ) : (
          <Link href="/checkout" className={`btn mt-5 w-full ${quote?.hasErrors ? "pointer-events-none opacity-50" : ""}`} aria-disabled={quote?.hasErrors || undefined}>
            Hacer mi pedido <Icon name="arrowRight" size={16} />
          </Link>
        )}
        {quote?.hasErrors ? <p className="mt-3 text-xs text-rose-deep">Corrige los productos marcados para continuar.</p> : null}
        <p className="mt-3 text-center text-xs text-ink-muted">¿Quieres añadir algo más? Te lo cotizamos por WhatsApp al comprar</p>
      </aside>
    </div>
  );
}
