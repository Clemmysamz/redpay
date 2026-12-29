import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Daily tasks",
  "Complete NnexoraPay tasks and track task rewards and approvals.",
);

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
