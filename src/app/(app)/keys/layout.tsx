import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Access keys",
  "Buy NnexoraPay access keys, submit payment proof, and manage active keys.",
);

export default function KeysLayout({ children }: { children: React.ReactNode }) {
  return children;
}
