import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("User account details", "Review an individual NnexoraPay customer account.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
