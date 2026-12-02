"use client";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useState } from "react";
import { PathnameSync } from "./PathnameSync";
import { Icon } from "@/components/ui/Icon";
import { cart, useCart } from "@/lib/cart/store";

const CartDrawer = dynamic(() => import("./CartDrawer"), { ssr: false });

export interface NavItem {
  label: string;
  href: string;
}

interface Props {
  nav: NavItem[];
  brandName: string;
  slogan: string;
  logo: { url: string; width: number; height: number };
  notice: string;
  whatsapp: string | null;
}

/** Cabecera sencilla y siempre visible: logo, cuatro enlaces y carrito. */
export function HeaderClient({ nav, brandName, logo, notice, whatsapp }: Props) {
  const { items, everOpened } = useCart();
  const [pathname, setPathname] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const onPath = useCallback((p: string) => {
    setPathname(p);
    setMenuOpen(false);
    cart.close();
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScrolled(window.scrollY > 12));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const goHome = (e: React.MouseEvent) => {
    if (window.location.pathname === "/" && !window.location.hash) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      setMenuOpen(false);
    }
  };
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  const count = items.length;
  const lh = 52;

  return (
    <>
      <Suspense fallback={null}><PathnameSync onChange={onPath} /></Suspense>
      {notice ? <div className="relative z-[65] bg-blush px-4 py-2 text-center text-[13px] font-medium text-ink-soft">{notice}</div> : null}
      <header className="header-main" data-scrolled={scrolled}>
        <div className="container-site flex h-full items-center justify-between gap-4">
          <Link href="/" onClick={goHome} className="flex shrink-0 items-center" aria-label={`${brandName} — inicio`}>
            <Image src={logo.url} alt={brandName} width={Math.round((logo.width / logo.height) * lh)} height={lh} preload className="w-auto" style={{ height: lh }} sizes="140px" quality={85} />
          </Link>

          <nav aria-label="Principal" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {nav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} onClick={item.href === "/" ? goHome : undefined} aria-current={isActive(item.href) ? "page" : undefined} className="nav-pill">{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => cart.open()} className="cart-btn" aria-label={`Abrir carrito (${count} ${count === 1 ? "producto" : "productos"})`}>
              <Icon name="bag" size={24} strokeWidth={1.5} />
              {count > 0 ? <span className="cart-badge" aria-hidden="true">{count}</span> : null}
            </button>
            <button type="button" onClick={() => setMenuOpen((v) => !v)} className="cart-btn lg:hidden" aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuOpen} aria-controls="menu-movil">
              <span className="relative block h-[16px] w-[24px]" aria-hidden="true">
                <span className={`absolute left-0 top-0 block h-[2px] w-full rounded bg-current transition-transform duration-300 ${menuOpen ? "translate-y-[7px] rotate-45" : ""}`} />
                <span className={`absolute left-0 top-[7px] block h-[2px] w-full rounded bg-current transition-opacity duration-200 ${menuOpen ? "opacity-0" : ""}`} />
                <span className={`absolute left-0 top-[14px] block h-[2px] w-full rounded bg-current transition-transform duration-300 ${menuOpen ? "-translate-y-[7px] -rotate-45" : ""}`} />
              </span>
            </button>
          </div>
        </div>
      </header>

      <div id="menu-movil" className={`fixed inset-x-0 z-[59] border-b border-line bg-cream shadow-lg transition-[transform,opacity] duration-300 lg:hidden ${menuOpen ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-4 opacity-0"}`} style={{ top: "var(--header-h)" }} inert={!menuOpen}>
        <nav aria-label="Menú móvil" className="container-site py-4">
          <ul>
            {nav.map((item) => (
              <li key={item.href} className="border-b border-line/70 last:border-0">
                <Link href={item.href} onClick={item.href === "/" ? goHome : undefined} aria-current={isActive(item.href) ? "page" : undefined} className={`block py-3.5 text-[17px] font-semibold ${isActive(item.href) ? "text-gold-deep" : "text-ink"}`}>{item.label}</Link>
              </li>
            ))}
          </ul>
          {whatsapp ? <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-sm mt-3 w-full"><Icon name="whatsapp" size={18} /> Pedir por WhatsApp</a> : null}
        </nav>
      </div>
      {everOpened ? <CartDrawer whatsapp={whatsapp} /> : null}
    </>
  );
}
