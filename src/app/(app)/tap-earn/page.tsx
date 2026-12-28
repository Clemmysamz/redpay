"use client";

import Link from "next/link";
import { Clock3, Coins, WalletCards } from "lucide-react";
import { formatTapEarnMoney, useTapEarnStatus } from "@/hooks/use-tap-earn-status";

export default function TapEarnPage() {
  const { status, loading, error } = useTapEarnStatus();

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
          Earn rewards
        </p>
        <h1 className="mt-1 text-2xl font-black text-white">Tap &amp; Earn</h1>
        <p className="mt-2 text-sm text-slate-400">
          Track your Tap &amp; Earn rewards and recent claims.
        </p>
        <Link
          href="/dashboard"
          className="mt-3 inline-flex text-sm font-bold text-[#14E5A5] hover:text-[#5df0c0]"
        >
          Go to dashboard to claim a reward
        </Link>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200"
        >
          {error}
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
            <WalletCards size={15} className="text-[#14E5A5]" />
            Total earned
          </p>
          <p className="mt-2 text-2xl font-black text-white">
            {loading ? "—" : formatTapEarnMoney(status?.totalEarnings ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Added to your earned balance
          </p>
        </article>
        <article className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
            <Coins size={15} className="text-[#14E5A5]" />
            Claim interval
          </p>
          <p className="mt-2 text-2xl font-black text-white">
            {status
              ? `${status.intervalHours}h ${status.intervalMinutes}m`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {status
              ? `${status.remainingToday} of ${status.dailyLimit} claims remaining today`
              : "Loading reward details"}
          </p>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-black text-white">Recent claims</h2>
            <p className="mt-1 text-xs text-slate-400">
              Your completed Tap &amp; Earn rewards
            </p>
          </div>
          <Clock3 size={18} className="text-[#14E5A5]" />
        </div>
        {loading ? (
          <p className="px-4 py-8 text-sm text-slate-400 sm:px-5">
            Loading claim history…
          </p>
        ) : status?.claims.length ? (
          <div className="divide-y divide-[#1E4A7A]/40">
            {status.claims.map((claim) => (
              <div
                key={claim.id}
                className="flex items-center gap-3 px-4 py-3 sm:px-5"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Coins size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">Reward claimed</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {new Date(claim.claimedAt).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
                
                <p className="text-sm font-black text-[#14E5A5]">
                  +{formatTapEarnMoney(Number(claim.amount))}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-slate-400 sm:px-5">
            Your completed claims will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
