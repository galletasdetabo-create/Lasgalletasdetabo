import type { Metadata } from "next";
import { PageBand } from "@/components/ui/PageBand";
import { getSettings } from "@/lib/data/public";
import { whatsappLink } from "@/lib/cms/settings";
import { CartView } from "@/components/checkout/CartView";

export const metadata: Metadata = { title: "Carrito", robots: { index: false, follow: true } };

export default async function CartPage() {
  const s = await getSettings();
  const wa = s.whatsapp.enabled ? whatsappLink(s.whatsapp.number, s.whatsapp.default_message) : null;
  return (
    <>
      <PageBand title="Carrito" />
      <div className="container-site pb-[70px] pt-[50px] md:pb-[100px] md:pt-[70px]">
        <CartView whatsapp={wa} />
      </div>
    </>
  );
}
