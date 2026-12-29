import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Withdrawal reviews", "Review and process NnexoraPay withdrawal requests.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
