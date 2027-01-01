import { Playfair_Display } from "next/font/google";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { isAcademyLocalEnabled } from "@/lib/academy/gate";
import { notFound, redirect } from "next/navigation";
import type { Viewport } from "next";
import "@/components/academy/chauffeur/concept-c.css";
import "@/components/academy/admin/academy-studio.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-academy-playfair",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function AcademyLocalLayout({ children }: { children: React.ReactNode }) {
  if (!isAcademyLocalEnabled()) notFound();
  const access = await requireAdminAccess();
  if (!access) redirect("/login");
  return <div className={`${playfair.variable} academy-c min-h-dvh overflow-x-clip bg-[#faf9f7]`}>{children}</div>;
}
