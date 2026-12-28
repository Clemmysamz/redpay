import type { Metadata } from "next";
import UserShell from "@/components/UserShell";

export const metadata: Metadata = {
  title: "Account",
  description: "Private account pages for NnexoraPay users.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <UserShell>{children}</UserShell>;
}
