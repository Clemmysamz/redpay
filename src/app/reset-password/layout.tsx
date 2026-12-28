import type { ReactNode } from "react";
import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Choose a new password",
  "Set a new password for your NnexoraPay account.",
);

export default function ResetPasswordLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
