import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Investment management", "Manage NnexoraPay investment plans and customer orders.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
