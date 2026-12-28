import type { Metadata } from "next";

export function privatePageMetadata(
  title: string,
  description: string,
): Metadata {
  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "NnexoraPay",
      title: `${title} | NnexoraPay`,
      description,
    },
    twitter: {
      card: "summary",
      title: `${title} | NnexoraPay`,
      description,
    },
    robots: {
      index: false,
      follow: false,
      googleBot: { index: false, follow: false, noimageindex: true },
    },
  };
}
