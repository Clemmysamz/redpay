import type { ReactNode } from "react";
import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Access restricted",
  "This NnexoraPay page is available only to authorized users.",
);

export default function UnauthorizedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
