import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Source_Sans_3 } from "next/font/google";
import "./driver-profile.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-profile-display",
});

const sans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-profile-sans",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#090909",
};

export const metadata: Metadata = {
  title: "Chauffeur Professional Profile | Vantage Lane",
  description: "Private professional profile for Vantage Lane chauffeurs.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function DriverProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`driver-profile-root ${display.variable} ${sans.variable}`}
      style={{ fontFamily: "var(--font-profile-sans), sans-serif" }}
    >
      {children}
    </div>
  );
}
