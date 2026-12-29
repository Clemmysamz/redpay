import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Account profile",
  "Manage your NnexoraPay profile and account settings.",
);

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
