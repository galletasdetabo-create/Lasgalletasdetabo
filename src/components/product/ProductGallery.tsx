"use client";
import Image from "next/image";
import { useState } from "react";
import type { ImageRef } from "@/lib/types";

/** Galería de la referencia: miniaturas verticales a la izquierda y fotografía principal; en móvil, miniaturas en dos columnas bajo la imagen. */
export function ProductGallery({ images, name }: { images: ImageRef[]; name: string }) {
  const [active, setActive] = useState(0);

  if (!images.length) {
    return <div className="aspect-[5/4] rounded-[28px] bg-gradient-to-br from-cream to-blush/60" aria-hidden="true" />;
  }
  const cur = images[active] ?? images[0];

  return (
    <div className="grid gap-3 lg:grid-cols-[68px_1fr]">
      <div className="order-2 flex gap-2 overflow-x-auto lg:order-1 lg:flex-col lg:overflow-visible" role="tablist" aria-label="Miniaturas">
        {images.map((im, i) => (
          <button
            key={im.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={`Ver imagen ${i + 1} de ${images.length}`}
            onClick={() => setActive(i)}
            className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-blush transition-opacity duration-300 lg:h-auto lg:w-full lg:aspect-square ${i === active ? "opacity-100 ring-2 ring-gold" : "opacity-80 hover:opacity-100"}`}
          >
            <Image src={im.url} alt="" fill sizes="(min-width:1024px) 84px, 45vw" className="object-cover" quality={60} />
          </button>
        ))}
      </div>
      <div className="order-1 lg:order-2">
        <div className="relative aspect-[3/2] overflow-hidden rounded-[24px] sm:aspect-[5/4] sm:rounded-[28px] bg-blush shadow-[0_24px_50px_-34px_rgba(102,61,38,0.5)] lg:aspect-[1/1]">
          <Image
            key={cur.id}
            src={cur.url}
            alt={cur.alt || `${name} — imagen ${active + 1}`}
            fill
            sizes="(min-width:1024px) 640px, 100vw"
            preload={active === 0}
            loading={active === 0 ? "eager" : "lazy"}
            placeholder={cur.blur ? "blur" : "empty"}
            blurDataURL={cur.blur ?? undefined}
            className="anim-fade-up object-cover"
            style={{ ["--d" as string]: 0 }}
          />
        </div>
        {images.some((i) => i.isStock) ? (
          <p className="it mt-3 !text-[16px] text-ink-muted">Fotografías de referencia. El producto final se elabora según tu pedido.</p>
        ) : null}
      </div>
    </div>
  );
}
