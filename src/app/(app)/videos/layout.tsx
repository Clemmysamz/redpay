import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Video rewards",
  "Watch NnexoraPay video activities and track eligible rewards.",
);

export default function VideosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
