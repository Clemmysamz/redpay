import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Withdraw earnings",
  "Submit and review NnexoraPay withdrawal requests.",
);

export default function WithdrawLayout({ children }: { children: React.ReactNode }) {
  return children;
}
