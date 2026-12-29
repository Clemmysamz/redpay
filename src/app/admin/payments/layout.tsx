import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Payment reviews", "Review and approve or reject NnexoraPay membership and access-key payments.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
