import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Tap & Earn",
  "Claim available NnexoraPay tap rewards and track your reward timer.",
);

export default function TapEarnLayout({ children }: { children: React.ReactNode }) {
  return children;
}
