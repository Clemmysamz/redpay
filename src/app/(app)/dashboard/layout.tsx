import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Wallet dashboard",
  "View your NnexoraPay wallet balances, recent activity, membership, and account overview.",
);

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
