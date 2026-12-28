import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const brandTitle = "NnexoraPay — Earn, Pay, Grow";
const brandDescription =
  "Explore platform activities, view account information, and keep track of rewards with NnexoraPay.";
const socialImage = siteUrl
  ? new URL("/opengraph-image.png", siteUrl).toString()
  : undefined;

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "300 800",
  display: "swap",
});

const geistMono = localFont({
  src: "../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: brandTitle,
    template: "%s | NnexoraPay",
  },
  applicationName: "NnexoraPay",
  description: brandDescription,
  keywords: [
    "NnexoraPay",
    "online activities",
    "rewards tracking",
    "account dashboard",
    "digital wallet",
  ],
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: "NnexoraPay",
    title: brandTitle,
    description: brandDescription,
    ...(siteUrl
      ? {
          url: siteUrl.toString(),
          images: [
            {
              url: new URL("/opengraph-image.png", siteUrl).toString(),
              width: 1200,
              height: 630,
              alt: "NnexoraPay — Earn, Pay, Grow",
            },
          ],
        }
      : {}),
  },
  twitter: {
    card: "summary_large_image",
    title: brandTitle,
    description: brandDescription,
    ...(socialImage ? { images: [socialImage] } : {}),
  },
};

export const viewport: Viewport = {
  themeColor: "#020B1A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="mobile-compact min-h-full flex flex-col">
        <TooltipProvider>
          {children}
          <Toaster richColors position="top-center" />
        </TooltipProvider>
      </body>
    </html>
  );
}
