import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Community",
  "Explore and follow NnexoraPay community updates and discussions.",
);

export default function CommunityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
