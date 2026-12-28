"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("error") === "reset_link_invalid") {
      toast.error("This NnexoraPay password reset link is invalid or expired. Request a new link and try again.");
      url.searchParams.delete("error");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const supabase = createClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      setSubmitting(false);
      return;
    }

    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
    } catch (updateError) {
      console.error("[Reset password] Failed to update password", updateError);
      setError(updateError instanceof Error ? updateError.message : "Could not update your password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7f6] px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="" aria-hidden="true" width={60} height={40} className="h-10 w-[60px] rounded-xl object-contain" />
          <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-600">NNEXORAPAY</p>
        </div>
        <h1 className="mt-2 text-2xl font-black text-[#132238]">Set a new password</h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">Your password has been updated.</p>
            <Link href="/login" className="inline-block text-sm font-bold text-emerald-700">Back to sign in</Link>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-500">Choose a new password for your NnexoraPay account.</p>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
            <Input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-5"
              placeholder="New password"
              aria-label="New password"
            />
            <Button type="submit" disabled={submitting} className="mt-4 w-full bg-[#132238] text-sm font-black text-white">
              {submitting ? "Updating…" : "Update password"}
            </Button>
          </>
        )}
      </form>
    </main>
  );
}
