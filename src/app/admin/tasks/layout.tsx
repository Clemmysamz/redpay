import { privatePageMetadata } from "@/lib/private-metadata";
export const metadata = privatePageMetadata("Task management", "Create and review NnexoraPay task submissions and rewards.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
