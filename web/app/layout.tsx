import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Trader Cockpit — Understand your trading risk",
    template: "%s · Trader Cockpit",
  },
  description:
    "Read-only trading analytics that explains your real performance after fees, funding, and risk.",
  applicationName: "Trader Cockpit",
  keywords: [
    "crypto trading journal",
    "trading risk analytics",
    "Hyperliquid analytics",
    "trader performance",
  ],
  authors: [{ name: "Trader Cockpit" }],
  creator: "Trader Cockpit",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    title: "Trader Cockpit — Understand your trading risk",
    description:
      "See what is helping or hurting your trading after fees, funding, and risk.",
    siteName: "Trader Cockpit",
    url: "/",
    images: [
      {
        url: "/og.png",
        width: 1536,
        height: 1024,
        alt: "Trader Cockpit risk analytics dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Trader Cockpit",
    description: "A clearer review of your trading performance and risk.",
    images: ["/og.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#06101c",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
