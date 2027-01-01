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
    <div className={`${playfair.variable} flex min-h-full min-w-0 w-full flex-1 flex-col bg-[#faf9f7]`}>
      <AcademyStudioChromeProvider>
        <AcademyShell>{children}</AcademyShell>
      </AcademyStudioChromeProvider>
    </div>
  );
}
