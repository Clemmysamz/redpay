import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("User administration", "Search and manage NnexoraPay customer accounts.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
