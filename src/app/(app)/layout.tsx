import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import UserShell from "@/components/UserShell";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = {
  title: "Account",
  description: "Private account pages for NnexoraPay users.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const supabase = await createServerSupabase();
  if (!supabase) redirect("/login");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#04142E] px-4 py-8 text-center text-sm text-slate-400">
          Loading your account...
        </div>
      }
    >
      <UserShell>{children}</UserShell>
    </Suspense>
  );
}
