import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Community management", "Create and manage NnexoraPay community content.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
