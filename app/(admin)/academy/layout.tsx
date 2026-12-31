import { isAcademyLocalEnabled } from "@/lib/academy/gate";
import { notFound } from "next/navigation";
import { AcademySubnav } from "@/components/academy/admin/AcademySubnav";

export default function AcademyAdminLayout({ children }: { children: React.ReactNode }) {
  if (!isAcademyLocalEnabled()) notFound();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AcademySubnav />
      {children}
    </div>
  );
}
