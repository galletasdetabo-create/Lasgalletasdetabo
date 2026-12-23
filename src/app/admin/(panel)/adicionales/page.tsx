import { PageHeader } from "@/components/admin/ui";
import { AddonManager } from "@/components/admin/AddonManager";
import { requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { getMediaIndex } from "@/lib/data/public";
import type { AddonRow } from "@/lib/types";

export default async function AddonsPage() {
  await requireStaff();
  const db = await createSessionClient();
  const [{ data }, media] = await Promise.all([db.from("addons").select("*").order("category").order("sort").order("created_at"), getMediaIndex()]);
  const rows = (data ?? []) as AddonRow[];
  const images: Record<string, string> = {};
  for (const r of rows) if (r.image_id && media[r.image_id]) images[r.image_id] = media[r.image_id].url;
  return (
    <>
      <PageHeader title="Adicionales para tus productos" description="Aquí puedes crear los complementos que tus clientes podrán agregar a cualquier producto de la tienda. Solo necesitas registrarlos una vez." />
      <AddonManager addons={rows} images={images} />
    </>
  );
}
