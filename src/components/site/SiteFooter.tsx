import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getImage, getSettings } from "@/lib/data/public";
import { instagramUrl, socialUrl, whatsappLink } from "@/lib/cms/settings";

// Mapa de Colombia con la marca en Cali (Valle del Cauca).
const MAP_EMBED = "https://www.openstreetmap.org/export/embed.html?bbox=-79.5%2C-4.5%2C-66.5%2C13.5&layer=mapnik&marker=3.4516%2C-76.5320";
const MAP_LINK = "https://www.google.com/maps/search/?api=1&query=Cali%2C+Valle+del+Cauca%2C+Colombia";

export async function SiteFooter() {
  const s = await getSettings();
  const logo = await getImage(s.brand.logo_id);
  const wa = s.whatsapp.enabled ? whatsappLink(s.whatsapp.number, s.whatsapp.default_message) : null;
  const ig = instagramUrl(s.social.instagram);
  const socials = [
    { name: "instagram" as IconName, label: "Instagram", href: ig },
    { name: "facebook" as IconName, label: "Facebook", href: socialUrl(s.social.facebook, "https://www.facebook.com/") },
    { name: "tiktok" as IconName, label: "TikTok", href: socialUrl(s.social.tiktok, "https://www.tiktok.com/@") },
    { name: "whatsapp" as IconName, label: "WhatsApp", href: wa },
  ].filter((x) => x.href);
  const year = new Date().getFullYear();
  const lh = 64;
  const lw = logo ? Math.round((logo.width / logo.height) * lh) : 84;
  const city = s.contact.city || "Cali, Valle del Cauca, Colombia";
  const links = [
    { href: "/", label: "Inicio" },
    { href: "/tienda", label: "Productos" },
    { href: "/ocasiones", label: "Ocasiones" },
    { href: "/contacto", label: "Contacto" },
    { href: "/nosotros", label: "Nosotros" },
    { href: "/preguntas-frecuentes", label: "Preguntas frecuentes" },
  ];
  const legal = [
    { href: "/legal/politicas", label: "Políticas del servicio" },
    { href: "/legal/envios", label: "Envíos y entregas" },
    { href: "/legal/cambios", label: "Devoluciones y reembolsos" },
    { href: "/legal/privacidad", label: "Privacidad y datos" },
    ...(s.legal.terms.trim() ? [{ href: "/legal/terminos", label: "Términos y condiciones" }] : []),
  ];
  const contact = [
    wa ? { icon: "whatsapp" as IconName, text: "Escríbenos por WhatsApp", href: wa } : null,
    s.contact.phone ? { icon: "phone" as IconName, text: s.contact.phone, href: `tel:${s.contact.phone.replace(/\s/g, "")}` } : null,
    ig ? { icon: "instagram" as IconName, text: s.social.instagram.startsWith("@") ? s.social.instagram : `@${s.social.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "")}`, href: ig } : null,
    s.contact.email ? { icon: "mail" as IconName, text: s.contact.email, href: `mailto:${s.contact.email}` } : null,
    { icon: "pin" as IconName, text: `${s.contact.show_address && s.contact.address ? `${s.contact.address}, ` : ""}${city}`, href: MAP_LINK },
    s.contact.hours ? { icon: "clock" as IconName, text: s.contact.hours, href: undefined } : null,
  ].filter(Boolean) as { icon: IconName; text: string; href?: string }[];

  return (
    <footer className="footer-brand mt-16">
      <div className="container-site grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.15fr_0.8fr_1.1fr_1.25fr]">
        <div>
          <Link href="/" aria-label={`${s.brand.name} — inicio`} className="inline-block">
            <Image src={logo?.url ?? "/brand/logo.webp"} alt={s.brand.name} width={lw} height={lh} className="w-auto" style={{ height: lh }} sizes="140px" />
          </Link>
          {s.footer.text ? <p className="it mt-4 max-w-[300px]">{s.footer.text}</p> : null}
          {socials.length ? (
            <ul className="mt-5 flex gap-2.5">
              {socials.map((x) => (
                <li key={x.label}>
                  <a href={x.href!} target="_blank" rel="noopener noreferrer" aria-label={x.label} className="footer-social"><Icon name={x.name} size={18} strokeWidth={1.5} /></a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <nav aria-label="Enlaces del pie de página">
          <p className="footer-title">Enlaces</p>
          <ul className="it mt-4 space-y-2">
            {links.map((l) => <li key={l.href}><Link href={l.href} className="footer-link">{l.label}</Link></li>)}
          </ul>
        </nav>

        <div>
          <p className="footer-title">Contáctanos</p>
          <ul className="it mt-4 space-y-3">
            {contact.map((c) => (
              <li key={c.text} className="flex items-start gap-3">
                <Icon name={c.icon} size={18} className="mt-1 shrink-0 text-gold" strokeWidth={1.6} />
                {c.href ? <a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="footer-link">{c.text}</a> : <span>{c.text}</span>}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="footer-title">Dónde estamos</p>
          <div className="mt-4 overflow-hidden rounded-[22px] border border-line bg-white shadow-sm">
            <iframe title={`Mapa de Colombia con la ubicación de Las Galletas de Tabo en ${city}`} src={MAP_EMBED} className="h-[190px] w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <a href={MAP_LINK} target="_blank" rel="noopener noreferrer" className="readmore mt-3 inline-flex items-center gap-1.5">{city} <Icon name="external" size={14} /></a>
          {s.contact.service_area ? <p className="mt-1 text-[13px] text-ink-muted">Cobertura: {s.contact.service_area}</p> : null}
        </div>
      </div>

      <div className="border-t border-line/80">
        <div className="container-site flex flex-wrap items-center justify-center gap-x-6 gap-y-2 py-4 text-[13.5px]">
          {legal.map((l) => <Link key={l.href} href={l.href} className="footer-link">{l.label}</Link>)}
        </div>
      </div>

      <div className="border-t border-line/80 bg-white/60">
        <div className="container-site flex flex-col items-center justify-between gap-2 py-5 text-center text-[13.5px] text-ink-muted md:flex-row md:text-left">
          <p>© {year} {s.footer.copyright || s.brand.name}. Todos los derechos reservados.</p>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <span>Desarrollado por <a href="https://technoultra.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-gold-deep underline underline-offset-2 hover:text-ink">technoultra.com</a></span>
            <Link href="/admin" className="inline-flex items-center gap-1 text-ink-muted/80 hover:text-ink" rel="nofollow"><Icon name="lock" size={13} /> Acceso administrativo</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
