"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock3, Coins, Gift, LoaderCircle, Timer, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type TapEarnClaim = {
  id: string;
  amount: number;
  claimedAt: string;
};

type TapEarnStatus = {
  enabled: boolean;
  rewardAmount: number;
  intervalHours: number;
  intervalMinutes: number;
  dailyLimit: number;
  todayClaimCount: number;
  remainingToday: number;
  totalEarnings: number;
  nextClaimAt: string | null;
  canClaim: boolean;
  serverNow: string;
  claims: TapEarnClaim[];
};

const formatMoney = (amount: number) => `₦${Number(amount).toLocaleString("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, "0")).join(":");
};

export default function TapEarnPage() {
  const [status, setStatus] = useState<TapEarnStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const dailyRefreshTarget = useRef<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/me/tap-earn", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load Tap & Earn");
      setStatus(body.status);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Tap & Earn");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadStatus(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadStatus]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadStatus();
    };
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadStatus]);

  useEffect(() => {
    if (!status?.nextClaimAt) return;

    const targetTime = Date.parse(status.nextClaimAt);
    const serverTimeAtFetch = Date.parse(status.serverNow);
    const monotonicStart = performance.now();
    const updateCountdown = () => {
      const estimatedServerTime = serverTimeAtFetch + performance.now() - monotonicStart;
      setRemainingSeconds(Math.max(0, Math.ceil((targetTime - estimatedServerTime) / 1000)));
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [status?.nextClaimAt, status?.serverNow]);

  useEffect(() => {
    if (
      !status?.nextClaimAt ||
      status.remainingToday > 0 ||
      remainingSeconds > 0 ||
      dailyRefreshTarget.current === status.nextClaimAt
    ) {
      return;
    }

    dailyRefreshTarget.current = status.nextClaimAt;
    const timeout = window.setTimeout(() => void loadStatus(), 1000);
    return () => window.clearTimeout(timeout);
  }, [loadStatus, remainingSeconds, status?.nextClaimAt, status?.remainingToday]);

  async function claimReward() {
    setClaiming(true);
    setError("");
    try {
      const response = await fetch("/api/me/tap-earn", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not claim your reward");
      toast.success(`Reward claimed: ${formatMoney(Number(body.claim?.amount))}`);
      await loadStatus();
    } catch (claimError) {
      const message = claimError instanceof Error ? claimError.message : "Could not claim your reward";
      setError(message);
      toast.error(message);
      await loadStatus();
    } finally {
      setClaiming(false);
    }
  }

  const canClaim = Boolean(
    status?.enabled &&
    status.remainingToday > 0 &&
    remainingSeconds === 0,
  );
  const claimLabel = !status?.enabled
    ? "Rewards paused"
    : status.remainingToday === 0
      ? "Daily limit reached"
      : remainingSeconds > 0
        ? `Ready in ${formatDuration(remainingSeconds)}`
        : "Claim reward";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
          Earn rewards
        </p>
        <h1 className="mt-1 text-2xl font-black text-white">Tap &amp; Earn</h1>
        <p className="mt-2 text-sm text-slate-400">
          Claim timed rewards and track what you have earned.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200"
        >
          {error}
        </p>
      )}

      <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-slate-400">
              <Gift size={16} className="text-[#14E5A5]" />
              Reward per claim
            </p>
            <p className="mt-2 text-3xl font-black text-white">
              {loading ? "—" : formatMoney(status?.rewardAmount ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172f] px-4 py-3 text-right">
            <p className="flex items-center justify-end gap-2 text-xs font-bold text-slate-400">
              <Timer size={14} className="text-[#14E5A5]" />
              {status?.remainingToday ?? "—"} of {status?.dailyLimit ?? "—"} left today
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-white">
              {loading ? "--:--:--" : formatDuration(remainingSeconds)}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-400">
          {!status?.enabled
            ? "Tap & Earn is currently paused."
            : status.remainingToday === 0
              ? "You have reached today's claim limit."
              : remainingSeconds === 0
                ? "Your reward is ready to claim."
                : "Your next claim will be ready when the timer ends."}
        </p>
        <Button
          onClick={() => void claimReward()}
          disabled={loading || claiming || !canClaim}
          className="mt-4 h-11 w-full rounded-xl bg-[#14E5A5] font-black text-[#020B1A] transition hover:bg-[#2ff0b6] disabled:bg-slate-700 disabled:text-slate-400 sm:w-auto sm:min-w-52"
        >
          {claiming ? (
            <>
              <LoaderCircle size={17} className="mr-2 animate-spin" />
              Claiming reward…
            </>
          ) : (
            claimLabel
          )}
        </Button>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
            <WalletCards size={15} className="text-[#14E5A5]" />
            Total earned
          </p>
          <p className="mt-2 text-2xl font-black text-white">
            {loading ? "—" : formatMoney(status?.totalEarnings ?? 0)}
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
                  +{formatMoney(Number(claim.amount))}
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
