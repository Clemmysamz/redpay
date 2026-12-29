import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Support",
  "Get help with NnexoraPay account, payment, withdrawal, and reward questions.",
);

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
