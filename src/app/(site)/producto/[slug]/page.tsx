import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon, iconOr } from "@/components/ui/Icon";
import { RichText } from "@/components/ui/RichText";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductForm } from "@/components/product/ProductForm";
import { ProductTabs } from "@/components/product/ProductTabs";
import { ProductViewTracker } from "@/components/product/ProductViewTracker";
import { ProductCard } from "@/components/shop/ProductCard";
import { BreadcrumbJsonLd, ProductJsonLd } from "@/components/seo/JsonLd";
import { SectionList } from "@/components/sections/Sections";
import { getCatalog, getProductBySlug, getSections, priceFrom } from "@/lib/data/public";
import { STOCK_STATUS } from "@/lib/labels";
import { formatCOP } from "@/lib/format";

export async function generateStaticParams() {
  const { products } = await getCatalog();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const p = await getProductBySlug(slug);
  if (!p) return { title: "Producto no encontrado", robots: { index: false } };
  const image = p.images?.[0];
  const description = p.seo_description || p.short_description;
  return {
    title: p.seo_title || p.name,
    description,
    alternates: { canonical: `/producto/${p.slug}` },
    openGraph: { type: "website", title: p.seo_title || p.name, description, images: image ? [{ url: image.url, width: image.width, height: image.height, alt: image.alt || p.name }] : undefined },
  };
}

function ProductSkeleton() {
  return (
    <div className="container-site pb-10 pt-12" aria-hidden="true">
      <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="skeleton aspect-[5/4]" />
        <div className="space-y-5"><div className="skeleton h-12 w-3/4" /><div className="skeleton h-8 w-40" /><div className="skeleton h-24" /><div className="skeleton h-72" /></div>
      </div>
    </div>
  );
}

export default function ProductPage(props: PageProps<"/producto/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetail params={props.params} />
    </Suspense>
  );
}

async function ProductDetail({ params }: { params: PageProps<"/producto/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const { products } = await getCatalog();
  const related = products.filter((p) => p.id !== product.id && (p.category_id === product.category_id || p.kind === product.kind)).slice(0, 4);
  const extraSections = await getSections("producto");
  const { price, compare, from } = priceFrom(product);
  const includes = (product.includes ?? []).filter((i) => i.visible !== false);
  const soldOut = product.stock_status === "agotado";
  const highlights = (product.highlights ?? []).length ? product.highlights : product.prep_time_text ? [{ icon: "clock", text: `Preparación ${product.prep_time_text}` }] : [];

  return (
    <>
      <div className="container-site pb-10 pt-2 md:pt-5">
        <nav aria-label="Migas de pan" className="hidden font-sans sm:block text-[13.5px] text-chocolate/80">
          <ol className="flex flex-wrap items-center gap-2">
            <li><Link href="/" className="flex items-center gap-1.5 hover:text-gold"><Icon name="home" size={17} /> Inicio</Link></li>
            <li aria-hidden="true" className="text-gold">›</li>
            <li><Link href="/tienda" className="hover:text-gold">Tienda</Link></li>
            {product.category ? (<><li aria-hidden="true" className="text-gold">›</li><li><Link href={`/tienda/${product.category.slug}`} className="hover:text-gold">{product.category.name}</Link></li></>) : null}
            <li aria-hidden="true" className="text-gold">›</li>
            <li className="font-semibold text-chocolate">{product.name}</li>
          </ol>
        </nav>

        <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-5">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <ProductGallery images={product.images ?? []} name={product.name} />
          </div>

          <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {(product.badge_text || product.category) ? (
              <p className="inline-flex items-center gap-2 rounded-2xl bg-blush px-3.5 py-1.5 font-sans text-[14px] font-bold text-gold-deep">
                <Icon name={iconOr(product.badge_icon)} size={20} /> {product.badge_text || product.category?.name}
              </p>
            ) : null}
            <h1 className="mt-2 !text-[clamp(26px,3vw,42px)] !font-bold !normal-case !leading-[1.05] !tracking-[-0.01em] italic">{product.name}</h1>
            <p className="mt-1 font-sans text-[clamp(26px,2.6vw,36px)] font-extrabold leading-none text-gold-deep">
              {from ? <span className="mr-2 text-[0.45em] font-semibold text-ink-muted">Desde</span> : null}
              {formatCOP(price)}
              {compare && compare > price ? <><span className="ml-3 text-[0.5em] font-normal text-ink-muted line-through">{formatCOP(compare)}</span><span className="ml-2 inline-block rounded-full bg-gold px-2.5 py-1 align-middle font-sans text-[12px] font-bold text-white">−{Math.round((1 - price / compare) * 100)} %</span></>: null}
              <span className={`ml-3 align-middle font-sans text-[11px] font-bold uppercase tracking-[0.14em] ${soldOut ? "text-ink-muted" : "text-chocolate/60"}`}>{STOCK_STATUS[product.stock_status]}</span>
            </p>
            {product.short_description ? <p className="mt-1.5 line-clamp-2 max-w-[640px] text-[15px] leading-snug text-chocolate/90">{product.short_description}</p> : null}

            {highlights.length ? (
              <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
                {highlights.map((h, i) => (
                  <li key={i} className="flex shrink-0 items-center gap-2.5 rounded-2xl bg-blush/60 px-3.5 py-2 sm:shrink">
                    <Icon name={iconOr(h.icon)} size={24} className="shrink-0 text-gold" strokeWidth={1.5} />
                    <span className="font-sans text-[13.5px] font-semibold leading-tight text-chocolate sm:text-[14px]">{h.text}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <ProductForm product={product} />

            {product.tags.length ? <p className="mt-5 text-[13.5px] text-ink-muted">Etiquetas: {product.tags.join(", ")}</p> : null}
          </div>

          <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-2">
            <ProductTabs
              tabs={[
                { id: "descripcion", label: "Descripción", content: <div className="plain-text"><RichText text={product.description} /></div> },
                {
                  id: "informacion",
                  label: "Información",
                  content: (product.info_text ?? "").trim() ? <div className="plain-text"><RichText text={product.info_text} /></div> : (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-[16px]">
                      <dt className="text-ink-muted">Disponibilidad</dt><dd>{STOCK_STATUS[product.stock_status]}</dd>
                      <dt className="text-ink-muted">Pedido mínimo</dt><dd>{product.min_quantity} {product.quantity_label}</dd>
                      {product.prep_time_text ? (<><dt className="text-ink-muted">Preparación</dt><dd>{product.prep_time_text}</dd></>) : null}
                    </dl>
                  ),
                },
              ]}
            />
            {includes.length ? (
              <section aria-labelledby="incluye">
                <h2 id="incluye" className="!text-[20px] !font-extrabold">{product.includes_title || "Incluye"}</h2>
                <ul className="mt-2 grid grid-cols-4 gap-2 sm:gap-3">
                  {includes.map((it, i) => (
                    <li key={i} className="flex flex-col items-center gap-1.5 rounded-2xl border border-blush bg-white px-1 py-2.5 text-center sm:px-2 sm:py-3 shadow-[0_14px_30px_-24px_rgba(102,61,38,0.5)]">
                      {it.image ? <span className="relative block h-10 w-10 sm:h-12 sm:w-12"><Image src={it.image.url} alt="" fill sizes="56px" className="object-contain" /></span> : <Icon name={iconOr(it.icon)} size={26} className="text-gold" strokeWidth={1.5} />}
                      <span className="font-sans text-[11.5px] font-semibold leading-tight text-chocolate sm:text-[13px]">{it.label}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>

        {related.length ? (
          <section className="mt-[80px] md:mt-[110px]" aria-labelledby="relacionados">
            <h2 id="relacionados" className="!text-[clamp(22px,2vw,28px)]" data-reveal>Productos relacionados</h2>
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((p, i) => <ProductCard key={p.id} product={p} index={i} sizes="(min-width:1024px) 24vw, (min-width:640px) 48vw, 100vw" />)}
            </div>
          </section>
        ) : null}
      </div>

      {/* Bloques editables desde el CRM (Contenido → Ficha de producto): galería de celebraciones, etc. */}
      <SectionList sections={extraSections} />

      <ProductJsonLd product={product} />
      <BreadcrumbJsonLd items={[{ name: "Inicio", path: "/" }, { name: "Tienda", path: "/tienda" }, ...(product.category ? [{ name: product.category.name, path: `/tienda/${product.category.slug}` }] : []), { name: product.name, path: `/producto/${product.slug}` }]} />
      <ProductViewTracker productId={product.id} />
    </>
  );
}
