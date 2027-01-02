import { Playfair_Display } from "next/font/google";
import { isAcademyLocalEnabled } from "@/lib/academy/gate";
import { notFound } from "next/navigation";
import type { Viewport } from "next";
import "@/components/academy/chauffeur/concept-c.css";
import "@/components/academy/admin/academy-studio.css";
import "@/components/academy/programme/programme.css";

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

// Holds no data. Every request is authorised by the learner API.
export default async function AcademyLearnerLayout({ children }: { children: React.ReactNode }) {
  if (!isAcademyLocalEnabled()) notFound();
  return <div className={`${playfair.variable} academy-c min-h-dvh overflow-x-clip bg-[#faf9f7]`}>{children}</div>;
}
