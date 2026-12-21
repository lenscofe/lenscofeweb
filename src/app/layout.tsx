import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

import { publicEnv } from "@/env";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: "LENS Coffee — Freshly roasted Ethiopian whole beans",
    template: "%s · LENS Coffee",
  },
  description:
    "Single-origin Ethiopian whole-bean coffee from Yirgacheffe, Guji, Sidama and Nekemte. Roasted in small batches in Addis Ababa. Delivery or pickup, order online or on Telegram.",
  openGraph: { type: "website", siteName: "LENS Coffee", locale: "en_ET" },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark light",
  // Edge to edge on notched phones; fixed bars pad themselves with env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // (The site layout's first script may mark <html> data-returning before React hydrates.)
    <html lang="en" className={`${inter.variable} ${serif.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
