import { privatePageMetadata } from "@/lib/private-metadata";

export const metadata = privatePageMetadata(
  "Spin & Win",
  "Use your NnexoraPay spins and view available cash and bonus prizes.",
);

export default function SpinLayout({ children }: { children: React.ReactNode }) {
  return children;
}
