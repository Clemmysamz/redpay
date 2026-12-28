"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type TapEarnClaim = {
  id: string;
  amount: number;
  claimedAt: string;
};

export type TapEarnStatus = {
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

export function formatTapEarnMoney(amount: number) {
  return `₦${Number(amount).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTapEarnDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return [hours, minutes, remainingSeconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function useTapEarnStatus() {
  const [status, setStatus] = useState<TapEarnStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const dailyRefreshTarget = useRef<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/me/tap-earn", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load Tap & Earn");
      }
      setStatus(body.status);
      setError("");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load Tap & Earn",
      );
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
      const estimatedServerTime =
        serverTimeAtFetch + performance.now() - monotonicStart;
      setRemainingSeconds(
        Math.max(0, Math.ceil((targetTime - estimatedServerTime) / 1000)),
      );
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

  const currentRemainingSeconds = status?.nextClaimAt ? remainingSeconds : 0;

  return {
    status,
    loading,
    error,
    setError,
    remainingSeconds: currentRemainingSeconds,
    loadStatus,
  };
}
