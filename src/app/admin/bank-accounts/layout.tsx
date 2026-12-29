import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Payment bank accounts", "Manage official NnexoraPay payment and withdrawal bank accounts.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
