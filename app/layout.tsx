import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { AttributionCapture } from "@/components/attribution-capture";
import { SITE_NAME, ogImages } from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.guimondvukovicgroup.com"),
  title: "Guimond Vukovic Group | Play Overseas & Earn Your Masters",
  description:
    "Free consulting services for NCAA, NAIA, USPORTS, and club athletes to earn Master's degrees while playing sports overseas in the UK.",
  keywords: [
    "play overseas",
    "NCAA athletes UK",
    "masters degree abroad",
    "student athlete scholarship UK",
    "play sports UK",
    "NAIA overseas",
  ],
  // Fallback share tags for routes without their own metadata (e.g. the 404 page).
  // Pages set their full metadata through pageMetadata() in lib/seo.ts.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    images: [{ url: ogImages.home.url, width: 1200, height: 630, alt: ogImages.home.alt }],
  },
  twitter: {
    card: "summary_large_image",
    images: [{ url: ogImages.home.url, alt: ogImages.home.alt }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-screen flex-col">
        <Header />
        <div className="flex flex-1 flex-col">{children}</div>
        <Footer />
        <AttributionCapture />
      </body>
      {/* Google Analytics (GA4) + Google Ads — single gtag.js load, both properties configured */}
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-KZTFPX40N3"
        strategy="afterInteractive"
      />
      <Script
        id="gtag-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-KZTFPX40N3');
            gtag('config', 'AW-17496410069');
          `,
        }}
      />
      {/* Nuwtonic SEO overlay loader. Audits only: automatic fixes must stay off in Nuwtonic (see gvg-study-next-app/docs/NUWTONIC_INTEGRATION.md). */}
      <Script
        src="https://cdn.nuwtonic.com/nuwtonic-overlay-loader.v1.js"
        data-site="nt_2DrIxxc38-ysQK-oWAWqpPRV"
        data-overlay-base="https://cdn.nuwtonic.com/overlays/v1"
        strategy="afterInteractive"
      />
    </html>
  );
}
