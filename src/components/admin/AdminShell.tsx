"use client";
import Image from "next/image";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Activity, Bell, BadgePercent, Calculator, ChevronDown, CircleHelp, CirclePlus, CreditCard, ExternalLink, House, ImageIcon, LayoutTemplate, LogOut,
  Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, Palette, Package, Search, Settings, ShieldCheck, ShoppingCart, Tag, Truck, Users, X, type LucideIcon,
} from "lucide-react";
import { PathnameSync } from "@/components/site/PathnameSync";
import { logoutAction } from "@/app/admin/acceso/actions";
import { globalSearchAction, type SearchHit } from "@/app/admin/(panel)/search-actions";
import type { AppRole } from "@/lib/types";

type NavLink = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean; badge?: "pedidos" | "mensajes" };
type Group = { title: string; items: NavLink[] };

// Mismas rutas y permisos de siempre; solo cambia la presentación.
const GROUPS: Group[] = [
  {
    title: "Tienda",
    items: [
      { href: "/admin", label: "Inicio", icon: House },
      { href: "/admin/pedidos", label: "Pedidos", icon: ShoppingCart, badge: "pedidos" },
      { href: "/admin/productos", label: "Productos", icon: Package },
      { href: "/admin/categorias", label: "Categorías", icon: Tag },
      { href: "/admin/adicionales", label: "Adicionales", icon: CirclePlus },
      { href: "/admin/cotizaciones", label: "Cotizaciones", icon: Calculator },
      { href: "/admin/clientes", label: "Clientes", icon: Users },
    ],
  },
  {
    title: "Sitio web",
    items: [
      { href: "/admin/medios", label: "Imágenes y medios", icon: ImageIcon },
      { href: "/admin/contenido", label: "Contenido de la tienda", icon: LayoutTemplate },
      { href: "/admin/identidad", label: "Diseño y marca", icon: Palette },
    ],
  },
  {
    title: "Administración",
    items: [
      { href: "/admin/ajustes", label: "Configuración", icon: Settings },
      { href: "/admin/mensajes", label: "Mensajes", icon: MessageSquare, badge: "mensajes" },
      { href: "/admin/cupones", label: "Cupones", icon: BadgePercent, adminOnly: true },
      { href: "/admin/entregas", label: "Métodos de entrega", icon: Truck, adminOnly: true },
      { href: "/admin/pagos", label: "Mercado Pago", icon: CreditCard, adminOnly: true },
      { href: "/admin/usuarios", label: "Usuarios y roles", icon: ShieldCheck, adminOnly: true },
      { href: "/admin/actividad", label: "Registro de actividad", icon: Activity },
    ],
  },
];

const KIND_LABEL: Record<SearchHit["kind"], string> = { pedido: "Pedidos", producto: "Productos", cliente: "Clientes" };

interface Props { role: AppRole; email: string; name: string; pendingOrders: number; unreadMessages: number; children: ReactNode }

export function AdminShell({ role, email, name, pendingOrders, unreadMessages, children }: Props) {
  const [pathname, setPathname] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const onPath = useCallback((p: string) => { setPathname(p); setDrawer(false); }, []);

  useEffect(() => {
    // Se lee tras montar para que el HTML del servidor y el del cliente coincidan.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setCollapsed(localStorage.getItem("crm-collapsed") === "1"); } catch { /* sin almacenamiento: se mantiene expandido */ }
  }, []);
  const toggleCollapsed = () => setCollapsed((c) => { try { localStorage.setItem("crm-collapsed", c ? "0" : "1"); } catch { /* ignorar */ } return !c; });

  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  const badgeOf = (b?: NavLink["badge"]) => (b === "pedidos" ? pendingOrders : b === "mensajes" ? unreadMessages : 0);

  const sidebar = (compact: boolean) => (
    <nav aria-label="CRM" className="flex h-full flex-col">
      <div className={`flex flex-col items-center gap-1 px-4 pb-3 pt-5 ${compact ? "" : "text-center"}`}>
        <Image src="/brand/logo.webp" alt="Las Galletas de Tabo" width={110} height={84} className={compact ? "h-9 w-auto" : "h-[72px] w-auto"} priority />
        {!compact ? <p className="text-[13px] text-ink-muted">Panel de administración</p> : null}
      </div>
      <div className="crm-scroll flex-1 overflow-y-auto px-3 pb-4">
        {GROUPS.map((g) => {
          const items = g.items.filter((i) => !i.adminOnly || role === "admin");
          return (
            <div key={g.title} className="mt-4 first:mt-1">
              {!compact ? <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted/80">{g.title}</p> : <hr className="mx-3 my-2 border-line first:hidden" />}
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const on = active(i.href);
                  const n = badgeOf(i.badge);
                  return (
                    <li key={i.href}>
                      <Link href={i.href} aria-current={on ? "page" : undefined} title={compact ? i.label : undefined}
                        className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition-colors ${compact ? "justify-center" : ""} ${on ? "bg-blush text-rose-deep" : "text-ink-soft hover:bg-surface-mist hover:text-ink"}`}>
                        <i.icon size={19} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
                        {!compact ? <span className="truncate">{i.label}</span> : <span className="sr-only">{i.label}</span>}
                        {n > 0 ? (compact
                          ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-deep" />
                          : <span className="ml-auto rounded-full bg-blush px-2 py-0.5 text-[12px] font-semibold text-rose-deep">{n}</span>) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="border-t border-line p-3">
        {!compact ? (
          <div className="rounded-xl bg-surface-soft p-3 text-[13px] ring-1 ring-line">
            <p className="flex items-center gap-2 font-medium text-ink"><span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> Tu tienda está activa</p>
            <Link href="/" target="_blank" className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white py-2 font-medium text-ink hover:border-rose-deep hover:text-rose-deep">Ver tienda <ExternalLink size={14} aria-hidden="true" /></Link>
          </div>
        ) : (
          <Link href="/" target="_blank" title="Ver tienda" className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-surface-mist"><ExternalLink size={18} /><span className="sr-only">Ver tienda</span></Link>
        )}
      </div>
    </nav>
  );

  return (
    <>
      <Suspense fallback={null}><PathnameSync onChange={onPath} /></Suspense>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white transition-[width] duration-200 lg:block ${collapsed ? "w-[76px]" : "w-[264px]"}`}>{sidebar(collapsed)}</aside>

      {/* Menú en móvil */}
      <div className={`fixed inset-0 z-50 lg:hidden ${drawer ? "" : "pointer-events-none"}`} aria-hidden={!drawer}>
        <div className={`absolute inset-0 bg-ink/30 transition-opacity duration-300 ${drawer ? "opacity-100" : "opacity-0"}`} onClick={() => setDrawer(false)} />
        <div className={`absolute inset-y-0 left-0 w-[86%] max-w-[300px] bg-white shadow-xl transition-transform duration-300 ${drawer ? "translate-x-0" : "-translate-x-full"}`} inert={!drawer}>
          <button type="button" onClick={() => setDrawer(false)} className="absolute right-3 top-4 flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-mist" aria-label="Cerrar menú"><X size={20} /></button>
          {sidebar(false)}
        </div>
      </div>

      <div className={`transition-[padding] duration-200 ${collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]"}`}>
        <TopBar role={role} email={email} name={name} pendingOrders={pendingOrders} unreadMessages={unreadMessages} collapsed={collapsed} onToggle={toggleCollapsed} onMenu={() => setDrawer(true)} />
        <main id="contenido" className="mx-auto min-w-0 max-w-[1500px] px-4 pb-16 pt-6 sm:px-8">{children}</main>
      </div>
    </>
  );
}

/* ----------------------------------------------------------------------------- Barra superior */
function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOut]);
}

function TopBar({ role, email, name, pendingOrders, unreadMessages, collapsed, onToggle, onMenu }: Omit<Props, "children"> & { collapsed: boolean; onToggle: () => void; onMenu: () => void }) {
  const [menu, setMenu] = useState<"bell" | "help" | "user" | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useOutside(wrap, () => setMenu(null));
  const display = name.trim() || (role === "admin" ? "Administrador" : "Editor");
  const initials = display.split(/\s+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  const alerts = pendingOrders + unreadMessages;
  const pop = "absolute right-0 top-12 z-40 w-72 rounded-2xl border border-line bg-white p-2 shadow-[0_18px_50px_-20px_rgba(23,23,43,0.35)]";
  const row = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink hover:bg-surface-mist";

  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur sm:px-8">
      <button type="button" onClick={onMenu} className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-surface-mist lg:hidden" aria-label="Abrir menú del CRM"><Menu size={21} /></button>
      <button type="button" onClick={onToggle} className="hidden h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-surface-mist lg:flex" aria-label={collapsed ? "Expandir menú" : "Contraer menú"}>{collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</button>
      <GlobalSearch />
      <div ref={wrap} className="ml-auto flex items-center gap-1">
        <div className="relative">
          <button type="button" onClick={() => setMenu(menu === "bell" ? null : "bell")} className="relative flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-surface-mist" aria-label={`Notificaciones${alerts ? ` (${alerts})` : ""}`} aria-expanded={menu === "bell"}>
            <Bell size={20} />{alerts ? <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-rose-deep ring-2 ring-white" /> : null}
          </button>
          {menu === "bell" ? (
            <div className={pop}>
              <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Notificaciones</p>
              {alerts ? (
                <>
                  {pendingOrders ? <Link href="/admin/pedidos" className={row} onClick={() => setMenu(null)}><ShoppingCart size={18} className="text-rose-deep" /> <span><b>{pendingOrders}</b> {pendingOrders === 1 ? "pedido pendiente" : "pedidos pendientes"}</span></Link> : null}
                  {unreadMessages ? <Link href="/admin/mensajes" className={row} onClick={() => setMenu(null)}><MessageSquare size={18} className="text-rose-deep" /> <span><b>{unreadMessages}</b> {unreadMessages === 1 ? "mensaje sin leer" : "mensajes sin leer"}</span></Link> : null}
                </>
              ) : <p className="px-3 pb-3 text-sm text-ink-muted">No tienes nada pendiente. ¡Todo al día!</p>}
            </div>
          ) : null}
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu(menu === "help" ? null : "help")} className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-surface-mist" aria-label="Ayuda" aria-expanded={menu === "help"}><CircleHelp size={20} /></button>
          {menu === "help" ? (
            <div className={pop}>
              <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">¿Cómo hago…?</p>
              <Link href="/admin/contenido" className={row} onClick={() => setMenu(null)}><LayoutTemplate size={18} className="text-rose-deep" /> Cambiar textos e imágenes de la tienda</Link>
              <Link href="/admin/productos" className={row} onClick={() => setMenu(null)}><Package size={18} className="text-rose-deep" /> Editar productos y precios</Link>
              <Link href="/admin/adicionales" className={row} onClick={() => setMenu(null)}><CirclePlus size={18} className="text-rose-deep" /> Crear adicionales para todos los productos</Link>
              <Link href="/admin/pedidos" className={row} onClick={() => setMenu(null)}><ShoppingCart size={18} className="text-rose-deep" /> Atender un pedido</Link>
              <p className="px-3 pb-2 pt-1 text-xs text-ink-muted">Los cambios de textos se publican con «Publicar cambios». Si algo no se ve, recarga con Ctrl + F5.</p>
            </div>
          ) : null}
        </div>
        <div className="relative ml-1">
          <button type="button" onClick={() => setMenu(menu === "user" ? null : "user")} className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 hover:bg-surface-mist" aria-label="Menú de usuario" aria-expanded={menu === "user"}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blush text-[13px] font-bold text-rose-deep">{initials || "A"}</span>
            <span className="hidden text-left leading-tight sm:block"><span className="block text-sm font-semibold">{display}</span><span className="block text-xs text-ink-muted">{role === "admin" ? "Administrador" : "Editor"}</span></span>
            <ChevronDown size={16} className="hidden text-ink-muted sm:block" />
          </button>
          {menu === "user" ? (
            <div className={pop}>
              <div className="px-3 py-2"><p className="truncate text-sm font-semibold">{display}</p><p className="truncate text-xs text-ink-muted" title={email}>{email}</p></div>
              <hr className="my-1 border-line" />
              <Link href="/" target="_blank" className={row}><ExternalLink size={18} className="text-ink-muted" /> Ver la tienda</Link>
              <form action={logoutAction}><button type="submit" className={`${row} w-full text-left text-rose-700`}><LogOut size={18} /> Cerrar sesión</button></form>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  useOutside(box, () => setOpen(false));

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); setOpen(true); } if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = ++seq.current;
    const t = setTimeout(() => start(async () => { const r = await globalSearchAction(q); if (id === seq.current) setHits(r); }), 250);
    return () => clearTimeout(t);
  }, [q]);

  const shown = q.trim().length >= 2 ? hits : null;
  return (
    <div ref={box} className="relative min-w-0 max-w-xl flex-1">
      <label className="relative block">
        <span className="sr-only">Buscar pedidos, clientes y productos</span>
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Buscar pedidos, clientes, productos…" autoComplete="off"
          className="h-11 w-full text-ellipsis rounded-xl border border-line bg-surface-soft pl-10 pr-4 text-sm sm:pr-16 text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-rose-deep focus:bg-white focus:ring-4 focus:ring-[rgba(109,61,235,0.12)]" />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden font-sans normal-case -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] font-medium text-ink-muted sm:block">Ctrl + K</kbd>
      </label>
      {open && q.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-12 z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-[0_18px_50px_-20px_rgba(23,23,43,0.35)]">
          {shown === null || pending ? <p className="px-3 py-3 text-sm text-ink-muted">Buscando…</p> : shown.length === 0 ? <p className="px-3 py-3 text-sm text-ink-muted">Sin resultados para «{q.trim()}».</p> : (
            (["pedido", "producto", "cliente"] as const).map((k) => {
              const list = shown.filter((h) => h.kind === k);
              return list.length ? (
                <div key={k} className="mb-1">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{KIND_LABEL[k]}</p>
                  {list.map((h) => (
                    <Link key={h.id} href={h.href} onClick={() => { setOpen(false); setQ(""); }} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-mist">
                      <span className="truncate font-medium">{h.title}</span><span className="truncate text-xs text-ink-muted">{h.subtitle}</span>
                    </Link>
                  ))}
                </div>
              ) : null;
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
