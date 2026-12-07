import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { getAdminSettings } from "@/lib/admin/settings";
import { getCotizadorData } from "@/lib/cotizador/server";
import { CotizacionesModule, type CotizacionesTabKey } from "@/components/admin/cotizador/CotizacionesModule";

const TAB_KEYS: CotizacionesTabKey[] = ["cotizador", "recetas", "ingredientes", "produccion", "configuracion"];

export default async function CotizacionesPage(props: PageProps<"/admin/cotizaciones">) {
  await requireStaff();
  const sp = await props.searchParams;
  const requested = typeof sp.tab === "string" ? sp.tab : "";
  const initialTab = (TAB_KEYS as string[]).includes(requested) ? (requested as CotizacionesTabKey) : "cotizador";
  const [settings, data] = await Promise.all([getAdminSettings(), getCotizadorData()]);

  return (
    <>
      <PageHeader
        title="Cotizaciones y costos"
        description="Calcula precios con costos reales, controla ingredientes e inventario y registra cada producción."
      />
      <CotizacionesModule initialTab={initialTab} data={data} settings={settings.cotizador} />
    </>
  );
}
