import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Withdrawal receipt",
  "View the status and payout details for a NnexoraPay withdrawal.",
);

export default function WithdrawalReceiptLayout({ children }: { children: React.ReactNode }) {
  return children;
}
