"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Copy, Gift, Link2, Share2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Referral = {
  id: string;
  role: "referrer" | "referred";
  status: string;
  registered_at: string;
  qualified_at: string | null;
  other_user: { full_name: string | null; username: string | null } | null;
  own_reward: Reward | null;
  referrer_reward: Reward | null;
  referred_reward: Reward | null;
};

type Reward = {
  amount: number;
  status: string;
  wallet_transaction_id: string | null;
};

type ReferralData = {
  referralCode: string | null;
  referrals: Referral[];
  totalCount: number;
  registeredCount: number;
  rewardedCount: number;
  creditedRewardCount: number;
  earnings: number;
  referralBonusReferrer: number;
  referralBonusReferred: number;
  settingsError: string | null;
};

const money = (value: number) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`;
const formatDate = (value: string) => new Date(value).toLocaleDateString("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const readableStatus = (status: string) => status.replaceAll("_", " ").replaceAll("-", " ");

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/me/referrals", { signal: controller.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load referral activity");
      setData(body);
    }).catch((loadError: unknown) => {
      if (controller.signal.aborted) return;
      console.error("[Referrals] Failed to load Supabase referrals", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load referral activity");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, []);

  const code = data?.referralCode ?? "";
  const referralPath = `/register?ref=${encodeURIComponent(code)}`;
  const referralLink = () => `${window.location.origin}${referralPath}`;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch (copyError) {
      console.error("[Referrals] Clipboard copy failed", copyError);
      toast.error("Clipboard access is unavailable");
    }
  }

  const stats = [
    { label: "Total referred", value: data?.totalCount },
    { label: "Registered referrals", value: data?.registeredCount },
    { label: "Rewarded referrals", value: data?.rewardedCount },
    { label: "Rewards credited", value: data?.creditedRewardCount },
  ];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Referrals</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Invite friends, earn together</h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-slate-400">Your referral code, rewards, and activity are read from your NnexoraPay account.</p>
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
      {data?.settingsError && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm font-bold text-amber-200">{data.settingsError}</p>}

      <section className="overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 text-white sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-slate-400">Referral bonuses</p>
            <p className="mt-2 max-w-xl text-base leading-7 text-slate-300">
              When someone registers with a valid referral code, both bonuses are automatically credited to earned balance.
            </p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#14E5A5]/10 text-[#14E5A5]"><Gift size={22} /></span>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Referrer&apos;s bonus</p>
            <p className="mt-1 text-2xl font-black">{data ? money(data.referralBonusReferrer) : "—"}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">New user&apos;s bonus</p>
            <p className="mt-1 text-2xl font-black">{data ? money(data.referralBonusReferred) : "—"}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Your referral earnings</p>
            <p className="mt-1 text-2xl font-black">{data ? money(data.earnings) : "—"}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{stat.label}</p>
            <p className="mt-2 text-3xl font-black text-white">{stat.value ?? "—"}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="min-w-0 rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><Share2 size={19} /></span>
            <div>
              <h2 className="text-lg font-black text-white">Your invite details</h2>
              <p className="mt-1 text-sm leading-6 text-slate-400">Copy and share your code or registration link.</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172f] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Referral code</p>
                  <p className="mt-1 text-xl font-black tracking-[0.12em] text-white">{code || (loading ? "Loading…" : "Unavailable")}</p>
                </div>
                <Button disabled={!code} onClick={() => void copy(code, "Referral code")} className="h-10 text-sm font-bold text-[#5df0c0] bg-[#14E5A5]/10 hover:bg-[#14E5A5]/20">
                  <Copy size={16} /> Copy code
                </Button>
              </div>
            </div>
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172f] p-4">
              <div className="flex items-center gap-3">
                <Link2 size={17} className="shrink-0 text-[#60A5FA]" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Registration link</p>
                  <p className="mt-1 truncate text-base font-bold text-slate-200">{referralPath}</p>
                </div>
                <button disabled={!code} onClick={() => void copy(referralLink(), "Referral link")} aria-label="Copy referral link" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#1E4A7A] text-slate-300 transition hover:border-[#14E5A5]/50 hover:text-[#14E5A5]">
                  <Copy size={17} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 sm:p-6">
          <h2 className="text-lg font-black text-white">How it works</h2>
          <ol className="mt-5 space-y-4">
            {[
              "Share your referral code or sign-up link.",
              "Your friend registers using your valid referral code.",
              "Both referral bonuses are credited automatically to earned balance.",
            ].map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#14E5A5]/10 text-xs font-black text-[#14E5A5]">{index + 1}</span>
                <p className="pt-1 text-base leading-6 text-slate-300">{step}</p>
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f]/70 p-3 text-sm leading-6 text-slate-400">Invalid codes and self-referrals do not earn bonuses. Referral rewards are recorded as successful wallet transactions.</div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-5 py-4">
          <div>
            <h2 className="text-lg font-black text-white">Referral history</h2>
            <p className="mt-1 text-sm text-slate-400">Your sent and received referrals, with each bonus status.</p>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2563EB]/15 text-[#60A5FA]"><Users size={19} /></span>
        </div>
        {data?.referrals.length ? (
          <div className="divide-y divide-[#1E4A7A]/50">
            {data.referrals.map((referral) => {
              const name = referral.other_user?.full_name || referral.other_user?.username || "NnexoraPay member";
              const username = referral.other_user?.username && referral.other_user.full_name
                ? `@${referral.other_user.username}`
                : null;

              return (
                <article key={referral.id} className="space-y-3 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-white">
                        {referral.role === "referrer" ? "Invited" : "Invited by"}: {name}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {referral.role === "referrer" ? "Registered" : "You registered"} {formatDate(referral.registered_at)}{username ? ` · @${username}` : ""}
                      </p>
                      <p className="mt-1 text-sm capitalize text-slate-400">
                        Referral {readableStatus(referral.status)}
                        {referral.qualified_at ? ` · qualified ${formatDate(referral.qualified_at)}` : ""}
                      </p>
                    </div>
                    <p className="text-sm font-black capitalize text-[#5df0c0]">
                      Your bonus: {referral.own_reward
                        ? `${money(referral.own_reward.amount)} · ${readableStatus(referral.own_reward.status)}`
                        : "Not issued"}
                    </p>
                  </div>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <p className="rounded-lg bg-[#07172f] p-3 text-slate-300">
                      Referrer&apos;s bonus: <span className="font-bold text-white">{formatReward(referral.referrer_reward)}</span>
                    </p>
                    <p className="rounded-lg bg-[#07172f] p-3 text-slate-300">
                      New user&apos;s bonus: <span className="font-bold text-white">{formatReward(referral.referred_reward)}</span>
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#14E5A5]/10 text-[#14E5A5]"><Users size={22} /></span>
            <p className="mt-3 text-base font-black text-white">{loading ? "Loading referral records…" : error ? "Referral activity is unavailable" : "No referrals yet"}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-400">
              {error ? "Please try again later." : "Share your invite details to get started. New activity will show here."}
            </p>
            {!loading && !error && <button disabled={!code} onClick={() => void copy(referralLink(), "Referral link")} className="mt-4 inline-flex items-center gap-2 text-sm font-black text-[#14E5A5] transition hover:text-[#5df0c0]">Copy invite link <ArrowRight size={14} /></button>}
          </div>
        )}
      </section>
    </div>
  );
}

function formatReward(reward: Reward | null): string {
  return reward
    ? `${money(reward.amount)} · ${readableStatus(reward.status)}`
    : "Not issued";
}
