import type { ReactNode } from "react";
import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Create an account",
  "Create an account to use the NnexoraPay platform.",
);

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
