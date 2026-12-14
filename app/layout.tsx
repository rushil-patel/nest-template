import type { Metadata, Viewport } from "next";
import { Caveat, Figtree, Fredoka } from "next/font/google";
import { Providers } from "@/components/Providers";
import { ServiceWorker } from "@/components/ServiceWorker";
import { TimeIcon } from "@/components/TimeIcon";
import "./globals.css";
import { APP_NAME } from "@/lib/brand";

// Little Pages type: Fredoka for display, Figtree for all UI, Caveat for the parents' handwriting.
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["500", "600"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "A private place for family and friends.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  referrer: "no-referrer",
  // The Home Screen keeps the awake portrait; the tab icon changes through the day (TimeIcon).
  icons: { icon: [{ url: "/icons/app/morning-32.png", sizes: "32x32", type: "image/png" }], apple: [{ url: "/icons/app/morning-180.png", sizes: "180x180" }] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#1f1b17" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fredoka.variable} ${figtree.variable} ${caveat.variable}`}>
      <body>
        <Providers>{children}</Providers>
        <TimeIcon />
        <ServiceWorker />
      </body>
    </html>
  );
}
