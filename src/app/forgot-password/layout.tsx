import type { ReactNode } from "react";
import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Reset your password",
  "Request a password reset for your NnexoraPay account.",
);

export default function ForgotPasswordLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
