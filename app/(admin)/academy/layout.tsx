import { Playfair_Display } from "next/font/google";
import { isAcademyLocalEnabled } from "@/lib/academy/gate";
import { notFound } from "next/navigation";
import { AcademyShell } from "@/components/academy/admin/AcademyShell";
import { AcademyStudioChromeProvider } from "@/components/academy/admin/AcademyStudioChrome";
import "@/components/academy/admin/academy-studio.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-academy-playfair",
  display: "swap",
});

export default function AcademyAdminLayout({ children }: { children: React.ReactNode }) {
  if (!isAcademyLocalEnabled()) notFound();
  return (
    <div className={`${playfair.variable} min-w-0 overflow-x-clip`}>
      <AcademyStudioChromeProvider>
        <AcademyShell>{children}</AcademyShell>
      </AcademyStudioChromeProvider>
    </div>
  );
}
