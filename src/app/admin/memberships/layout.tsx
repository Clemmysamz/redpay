import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Membership management", "Manage NnexoraPay membership plans and activated memberships.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
