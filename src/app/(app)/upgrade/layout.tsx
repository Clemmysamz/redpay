import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Membership plans",
  "Compare and upgrade NnexoraPay membership plans.",
);

export default function UpgradeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
