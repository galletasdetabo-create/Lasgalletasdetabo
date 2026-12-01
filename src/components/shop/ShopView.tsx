import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { PageBand } from "@/components/ui/PageBand";
import { ProductCard } from "./ProductCard";
import { SortSelect } from "./SortSelect";
import { getCatalog, priceFrom } from "@/lib/data/public";
import type { Category, Product } from "@/lib/types";

const SORTS = ["destacados", "precio-asc", "precio-desc", "nombre", "recientes"];

type SP = Promise<Record<string, string | string[] | undefined>>;

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function applyFilters(products: Product[], f: { q: string; sort: string; availability: string; min: number | null; max: number | null }) {
  let out = products;
  if (f.q) {
    const n = normalize(f.q);
    out = out.filter((p) => normalize([p.name, p.short_description, p.category?.name ?? "", p.tags.join(" ")].join(" ")).includes(n));
  }
  if (f.availability === "disponibles") out = out.filter((p) => p.stock_status !== "agotado");
  const price = (p: Product) => priceFrom(p).price;
  if (f.min != null) out = out.filter((p) => price(p) >= f.min!);
  if (f.max != null) out = out.filter((p) => price(p) <= f.max!);
  switch (f.sort) {
    case "precio-asc": return [...out].sort((a, b) => price(a) - price(b));
    case "precio-desc": return [...out].sort((a, b) => price(b) - price(a));
    case "nombre": return [...out].sort((a, b) => a.name.localeCompare(b.name, "es"));
    case "recientes": return [...out].sort((a, b) => b.created_at.localeCompare(a.created_at));
    default: return [...out].sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.sort - b.sort);
  }
}

async function Results({ searchParams, category }: { searchParams: SP; category: Category | null }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined)) ?? "";
  const q = one("q").slice(0, 60);
  const sort = SORTS.includes(one("orden")) ? one("orden") : "destacados";
  const { products, categories } = await getCatalog();
  const base = category ? products.filter((p) => p.category_id === category.id) : products;
  const filtered = applyFilters(base, { q, sort, availability: "", min: null, max: null });
  const action = category ? `/tienda/${category.slug}` : "/tienda";
  const chip = (active: boolean) => `rounded-full border px-4 py-2 text-[14.5px] font-semibold transition-colors ${active ? "border-gold bg-gold text-white" : "border-line bg-white text-ink hover:bg-blush"}`;

  return (
    <div>
      <nav aria-labelledby="w-categorias" className="flex flex-wrap justify-center gap-2">
        <h2 id="w-categorias" className="sr-only">Categorías</h2>
        <Link href="/tienda" aria-current={!category ? "page" : undefined} className={chip(!category)}>Todo</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/tienda/${c.slug}`} aria-current={category?.id === c.id ? "page" : undefined} className={chip(category?.id === c.id)}>{c.name}</Link>
        ))}
      </nav>

      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <form action={action} method="get" role="search" className="relative w-full sm:max-w-[340px]">
          <input type="hidden" name="orden" value={sort} />
          <label htmlFor="buscar-q" className="sr-only">Buscar productos</label>
          <input id="buscar-q" name="q" defaultValue={q} placeholder="Buscar productos…" maxLength={60} className="field pr-12" />
          <button type="submit" className="absolute right-1 top-1 flex h-[44px] w-11 items-center justify-center text-gold-deep hover:text-ink" aria-label="Buscar"><Icon name="search" size={18} strokeWidth={1.6} /></button>
        </form>
        <div className="flex items-center gap-4">
          <p className="text-[14.5px] text-ink-muted" aria-live="polite">
            {filtered.length === 1 ? "Mostrando 1 resultado" : `Mostrando ${filtered.length} resultados`}
            {q ? <> · <Link href={action} className="underline underline-offset-4 hover:text-gold-deep">Quitar búsqueda</Link></> : null}
          </p>
          <SortSelect action={action} current={sort} hidden={{ q, disponibilidad: "", min: "", max: "" }} />
        </div>
      </div>

      {filtered.length ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => <ProductCard key={p.id} product={p} index={i} eager={i < 3} sizes="(min-width:1024px) 31vw, (min-width:640px) 48vw, 100vw" />)}
        </div>
      ) : (
        <div className="mt-10 rounded-[26px] border border-line bg-white p-12 text-center">
          <p className="font-serif text-[22px] font-semibold">No encontramos productos</p>
          <p className="it mt-3">Prueba con otra búsqueda o explora todas las categorías.</p>
          <Link href="/tienda" className="btn btn-outline mt-7">Ver todos los productos</Link>
        </div>
      )}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="skeleton h-[44px]" />
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (<div key={i} className="skeleton aspect-[4/5] rounded-[26px]" />))}
      </div>
    </div>
  );
}

export async function ShopView({ searchParams, category }: { searchParams: SP; category: Category | null }) {
  return (
    <>
      <PageBand title={category?.name ?? "Productos"} />
      <div className="container-site pb-[70px] pt-[36px] md:pb-[100px] md:pt-[48px]">
        {category?.description ? <p className="it-lg mx-auto mb-8 max-w-[680px] text-center">{category.description}</p> : null}
        <Suspense fallback={<GridSkeleton />}>
          <Results searchParams={searchParams} category={category} />
        </Suspense>
      </div>
    </>
  );
}
