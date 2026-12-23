import { Inter } from "next/font/google";
import "../admin.css";
import { requireStaff } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";
import { StaleDeployGuard } from "@/components/admin/StaleDeployGuard";
import { createSessionClient } from "@/lib/supabase/server";

// La tipografía del CRM se carga solo en las rutas del panel; la tienda pública no la usa.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", weight: ["400", "500", "600", "700"] });

/** Sin sesión de equipo se redirige antes de enviar nada al navegador (respuesta 307). */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const db = await createSessionClient();
  const [pending, unread] = await Promise.all([
    db.from("orders").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
    db.from("contact_messages").select("id", { count: "exact", head: true }).eq("is_read", false),
  ]);
  return (
    <div className={`${inter.variable} crm min-h-dvh`}>
      <StaleDeployGuard />
      <AdminShell role={user.role} email={user.email} name={user.fullName ?? ""} pendingOrders={pending.count ?? 0} unreadMessages={unread.count ?? 0}>{children}</AdminShell>
    </div>
  );
}
