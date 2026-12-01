import { getImage, getSettings } from "@/lib/data/public";
import { whatsappLink } from "@/lib/cms/settings";
import { HeaderClient, type NavItem } from "./HeaderClient";

export async function SiteHeader() {
  const s = await getSettings();
  const logo = await getImage(s.brand.logo_id);
  const nav: NavItem[] = [
    { label: "Inicio", href: "/" },
    { label: "Productos", href: "/tienda" },
    { label: "Ocasiones", href: "/ocasiones" },
    { label: "Contacto", href: "/contacto" },
  ];
  const wa = s.whatsapp.enabled ? whatsappLink(s.whatsapp.number, s.whatsapp.default_message) : null;

  return (
    <HeaderClient
      nav={nav}
      brandName={s.brand.name}
      slogan={s.brand.slogan}
      logo={logo ? { url: logo.url, width: logo.width, height: logo.height } : { url: "/brand/logo.webp", width: 720, height: 548 }}
      notice={s.commerce.notice_enabled ? s.commerce.notice_text : ""}
      whatsapp={wa}
    />
  );
}
