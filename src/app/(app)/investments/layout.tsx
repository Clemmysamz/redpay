import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Investments",
  "Review NnexoraPay investment plans, submit investments, and track your orders.",
);

export default function InvestmentsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
