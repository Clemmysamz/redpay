import type { ReactNode } from "react";
import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Sign in",
  "Sign in to your NnexoraPay account.",
);

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
