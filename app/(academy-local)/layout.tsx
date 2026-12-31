import { requireAdminAccess } from "@/lib/auth/require-admin";
import { isAcademyLocalEnabled } from "@/lib/academy/gate";
import { notFound, redirect } from "next/navigation";
import "@/components/academy/chauffeur/concept-c.css";

export default async function AcademyLocalLayout({ children }: { children: React.ReactNode }) {
  if (!isAcademyLocalEnabled()) notFound();
  const access = await requireAdminAccess();
  if (!access) redirect("/login");
  return <div className="min-h-dvh bg-[#faf9f7]">{children}</div>;
}
