"use client";
import Link from "next/link";
import { useState } from "react";
import { cart } from "@/lib/cart/store";
import { track } from "@/lib/analytics";
import { Icon } from "@/components/ui/Icon";

export interface QuickAddProduct {
  id: string;
  slug: string;
  name: string;
  image: string | null;
  unitPrice: number;
  minQuantity: number;
  maxQuantity: number;
  quantityStep: number;
  quantityLabel: string;
  /** Si el producto necesita elegir opciones o personalizar, el botón lleva a su ficha. */
  needsOptions: boolean;
  soldOut: boolean;
}

/** Botón principal de la tarjeta: agrega al carrito los productos sencillos y lleva a la ficha los que piden opciones. */
export function QuickAdd({ p }: { p: QuickAddProduct }) {
  const [added, setAdded] = useState(false);
  if (p.soldOut) return <span className="btn btn-sm w-full opacity-60" aria-disabled="true">Agotado</span>;
  if (p.needsOptions) return <Link href={`/producto/${p.slug}`} className="btn btn-sm w-full">Elegir opciones</Link>;
  return (
    <button
      type="button"
      className="btn btn-sm w-full"
      onClick={() => {
        cart.add({
          productId: p.id, slug: p.slug, name: p.name, image: p.image, variantId: null, variantName: null, unitPrice: p.unitPrice,
          quantity: p.minQuantity, minQuantity: p.minQuantity, maxQuantity: p.maxQuantity, quantityStep: p.quantityStep, quantityLabel: p.quantityLabel,
          customization: {}, details: [], referenceImagePath: null, referenceImageName: null, neededBy: null,
        });
        track("add_to_cart", { productId: p.id });
        setAdded(true);
        window.setTimeout(() => setAdded(false), 2200);
      }}
    >
      <Icon name={added ? "check" : "bag"} size={17} /> {added ? "Agregado" : "Agregar al carrito"}
    </button>
  );
}
