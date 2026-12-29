import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Transaction history",
  "Review NnexoraPay wallet transactions and account activity.",
);

export default function HistoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
