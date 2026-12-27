"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { authCallbackUrl } from "@/lib/supabase/auth-callback-url";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const supabase = createClient();
    if (!supabase) {
      setError("Supabase is not configured. Please try again later.");
      setSubmitting(false);
      return;
    }

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authCallbackUrl("/reset-password"),
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (resetError) {
      console.error("[Forgot password] Failed to send reset email", resetError);
      setError(resetError instanceof Error ? resetError.message : "Could not send reset instructions.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7f6] px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
        <h1 className="text-2xl font-black text-[#132238]">Reset your NnexoraPay password</h1>
        {sent ? (
          <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">
            If this email is registered, password reset instructions are on their way.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-500">Enter your account email and we’ll send a secure reset link.</p>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
            <Input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-5"
              placeholder="Email address"
              aria-label="Email address"
            />
            <Button type="submit" disabled={submitting} className="mt-4 w-full bg-[#132238] py-3 text-sm font-black text-white">
              {submitting ? "Sending…" : "Send reset link"}
            </Button>
          </>
        )}
      </form>
    </main>
  );
}
