import { Sidebar, Topbar } from "@/components/layout";
import { AdminAppShell } from "@/components/layout/admin-app-shell";
import { getUserRole } from "@/lib/auth/roles";
import { redirect } from "next/navigation";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { hasAccess } = await getUserRole();

  if (!hasAccess) {
    redirect("/access-denied");
  }

  return (
    <AdminAppShell sidebar={<Sidebar />} topbar={<Topbar />}>
      {children}
    </AdminAppShell>
  );
}
