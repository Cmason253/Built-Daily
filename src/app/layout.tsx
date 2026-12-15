import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter, Inter_Tight } from "next/font/google";
import { Toaster } from "@/components/shared/toaster";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap", weight: ["500", "600", "700"] });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-cormorant", display: "swap", weight: ["400", "500"], style: ["italic", "normal"] });

export const metadata: Metadata = {
  title: { default: "BUILT DAILY — Mind. Body. Purpose.", template: "%s · BUILT DAILY" },
  description: "Private mentorship for ambitious people. Better is built daily.",
  applicationName: "BUILT DAILY",
  appleWebApp: { capable: true, title: "BUILT DAILY", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/icon-180.png" },
  robots: { index: false, follow: false }, // flip on at public launch (Phase 3)
};

export const viewport: Viewport = {
  themeColor: "#0d0d0d",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${interTight.variable} ${cormorant.variable}`}>
      <body className="min-h-dvh">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
