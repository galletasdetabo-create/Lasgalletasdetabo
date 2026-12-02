import Image from "next/image";
import Link from "next/link";
import { priceFrom } from "@/lib/data/public";
import { formatCOP } from "@/lib/format";
import type { Product } from "@/lib/types";
import { QuickAdd } from "./QuickAdd";

/** Tarjeta de producto: foto, nombre, descripción corta, precio y botón para agregar al carrito. */
export function ProductCard({ product, sizes = "(min-width:1024px) 33vw, 50vw", eager = false }: { product: Product; index?: number; sizes?: string; eager?: boolean }) {
  const [main] = product.images ?? [];
  const { price, compare, from } = priceFrom(product);
  const soldOut = product.stock_status === "agotado";
  const onSale = compare != null && compare > price;
  const needsOptions = (product.variants?.length ?? 0) > 0 || product.customization_fields.some((f) => f.required);
  return (
    <article className="pcard group relative">
      <Link href={`/producto/${product.slug}`} className="block" aria-label={`${product.name}, ${from ? "desde " : ""}${formatCOP(price)}`}>
        <div className="pcard-img relative">
          {main ? (
            <Image
              src={main.url}
              alt={main.alt || product.name}
              fill
              sizes={sizes}
              className="object-cover"
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              placeholder={main.blur ? "blur" : "empty"}
              blurDataURL={main.blur ?? undefined}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-cream to-blush" aria-hidden="true" />
          )}
          {soldOut ? <span className="tag-box">Agotado</span> : onSale ? <span className="tag-box">Oferta −{Math.round((1 - price / compare!) * 100)} %</span> : null}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <Link href={`/producto/${product.slug}`} className="block">
          <h3 className="pcard-title">{product.name}</h3>
        </Link>
        {product.short_description ? <p className="it mt-1.5 line-clamp-2 !text-[14.5px] !leading-[1.5]">{product.short_description}</p> : null}
        <p className="pcard-price mt-3">
          {from ? <span>Desde </span> : null}
          <strong>{formatCOP(price)}</strong>
          {onSale ? <span className="ml-2 text-ink-muted line-through">{formatCOP(compare!)}</span> : null}
        </p>
        <div className="mt-auto pt-4">
          <QuickAdd
            p={{
              id: product.id, slug: product.slug, name: product.name, image: main?.url ?? null, unitPrice: price,
              minQuantity: product.min_quantity, maxQuantity: product.max_quantity, quantityStep: product.quantity_step,
              quantityLabel: product.quantity_label, needsOptions, soldOut,
            }}
          />
        </div>
      </div>
    </article>
  );
}
