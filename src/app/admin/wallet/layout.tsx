import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Wallet administration", "Review and manage NnexoraPay customer wallet balances and activity.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
