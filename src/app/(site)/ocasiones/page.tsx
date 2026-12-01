import type { Metadata } from "next";
import { CmsPage } from "@/components/sections/CmsPage";
import { PageBand } from "@/components/ui/PageBand";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Ocasiones",
  description: "Cumpleaños, aniversarios, desayunos sorpresa, regalos, cenas y celebraciones: encuentra el detalle dulce ideal para cada ocasión o pídelo personalizado por WhatsApp.",
  alternates: { canonical: "/ocasiones" },
};

export default function OccasionsPage() {
  return (
    <>
      <PageBand title="Ocasiones" />
      <CmsPage page="ocasiones" fallbackTitle="Ocasiones" />
      <BreadcrumbJsonLd items={[{ name: "Inicio", path: "/" }, { name: "Ocasiones", path: "/ocasiones" }]} />
    </>
  );
}
