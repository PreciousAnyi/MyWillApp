import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { headers } from "next/headers";
import { Providers } from "@/components/providers";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { brand } from "@/config/brand";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });

const description =
  "Record where your bank accounts, fintech wallets, land and other assets are, choose people you trust, and we'll check in on you. If you stop responding, they get access after careful verification.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: `${brand.name}: ${brand.tagline}`, template: `%s | ${brand.name}` },
  description,
  applicationName: brand.name,
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: `${brand.name}: ${brand.tagline}`,
    description,
    locale: "en_NG",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `${brand.name}: ${brand.tagline}` }],
  },
  twitter: { card: "summary_large_image", title: brand.name, description, images: ["/og.png"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3D0C16" },
    { media: "(prefers-color-scheme: dark)", color: "#3D0C16" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en-NG" suppressHydrationWarning className={geist.variable}>
      <body className="min-h-dvh">
        <Providers nonce={nonce}>
          {children}
          <RegisterServiceWorker />
        </Providers>
      </body>
    </html>
  );
}
