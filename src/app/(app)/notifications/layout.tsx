import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Notifications",
  "View NnexoraPay payment, task, investment, withdrawal, and reward notifications.",
);

export default function NotificationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
