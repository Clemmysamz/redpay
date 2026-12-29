import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Access products", "Manage NnexoraPay access-key products and pricing.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
