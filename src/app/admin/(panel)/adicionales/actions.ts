"use server";
import { z } from "zod";
import { logActivity, requireStaff } from "@/lib/auth";
import { createSessionClient } from "@/lib/supabase/server";
import { refreshPublic } from "@/lib/admin/revalidate";

const Schema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Escribe el nombre del adicional.").max(80, "El nombre es demasiado largo."),
  description: z.string().trim().max(300, "La descripción es demasiado larga."),
  price: z.number({ error: "Escribe el precio por unidad." }).int("El precio debe ser un número entero.").min(0, "El precio no puede ser negativo.").max(100_000_000, "El precio es demasiado alto."),
  image_id: z.uuid().nullable(),
  category: z.string().trim().min(1, "Elige o escribe una categoría.").max(40, "La categoría es demasiado larga."),
  is_active: z.boolean(),
});

/** Crea o modifica un adicional. Al crearlo aparece solo en todos los productos (no se asigna producto por producto). */
export async function saveAddonAction(input: unknown) {
  const user = await requireStaff();
  const p = Schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { id, ...row } = p.data;
  const db = await createSessionClient();
  const { data: same } = await db.from("addons").select("id").ilike("name", row.name.replace(/[%_]/g, "\\$&")).eq("is_archived", false);
  if ((same ?? []).some((a) => a.id !== id)) return { ok: false, error: "Ya tienes un adicional con ese nombre. Cámbiale el nombre o edita el que ya existe." };
  if (id) {
    const { error } = await db.from("addons").update(row).eq("id", id);
    if (error) return { ok: false, error: "No se pudieron guardar los cambios. Inténtalo de nuevo." };
  } else {
    const { data: last } = await db.from("addons").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
    const key = "a_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    const { error } = await db.from("addons").insert({ ...row, key, sort: (last?.sort ?? 0) + 1 });
    if (error) return { ok: false, error: "No se pudo agregar el adicional. Inténtalo de nuevo." };
  }
  await logActivity(user, id ? "editó adicional" : "creó adicional", "adicional", id ?? null, { nombre: row.name, precio: row.price });
  refreshPublic("catalog");
  return { ok: true };
}

/** Marca un adicional como disponible o no disponible en todos los productos. */
export async function setAddonAvailableAction(id: string, available: boolean) {
  const user = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Adicional no válido." };
  const db = await createSessionClient();
  const { error } = await db.from("addons").update({ is_active: !!available }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar la disponibilidad." };
  await logActivity(user, available ? "activó adicional" : "desactivó adicional", "adicional", id);
  refreshPublic("catalog");
  return { ok: true };
}

/** Archiva un adicional (deja de mostrarse pero conserva su historia) o lo restaura. */
export async function archiveAddonAction(id: string, archived: boolean) {
  const user = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Adicional no válido." };
  const db = await createSessionClient();
  const { error } = await db.from("addons").update(archived ? { is_archived: true, is_active: false } : { is_archived: false }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo completar la acción." };
  await logActivity(user, archived ? "archivó adicional" : "restauró adicional", "adicional", id);
  refreshPublic("catalog");
  return { ok: true };
}
