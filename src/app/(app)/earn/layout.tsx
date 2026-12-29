import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Earn",
  "Explore and complete NnexoraPay earning activities.",
);

export default function EarnLayout({ children }: { children: React.ReactNode }) {
  return children;
}
