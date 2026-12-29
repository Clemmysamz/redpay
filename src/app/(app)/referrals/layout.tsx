import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Referrals",
  "Manage your NnexoraPay referral link and track referral rewards.",
);

export default function ReferralsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
