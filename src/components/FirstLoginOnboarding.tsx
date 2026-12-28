"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpenText,
  Check,
  CircleHelp,
  Coins,
  Gift,
  LoaderCircle,
  TrendingUp,
  Users,
  WalletCards,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type OnboardingState = {
  communityStatus: "pending" | "completed" | "skipped";
  earningsCompleted: boolean;
  completedAt: string | null;
};
type Stage = "community" | "earnings" | null;
type Community = {
  slug: string;
  name: string;
  description: string | null;
  platform: string;
};
type Task = {
  id: string;
  title: string;
  reward_amount: number | string;
};
type TapEarnStatus = {
  enabled: boolean;
  rewardAmount: number;
  intervalHours: number;
  intervalMinutes: number;
  dailyLimit: number;
};
type EarningsDetails = {
  tasks: Task[] | null;
  tapEarn: TapEarnStatus | null;
  withdrawal: {
    minimumWithdrawal: number | null;
    withdrawalFeePercent: number | null;
    processingTime: string | null;
  } | null;
  loading: boolean;
  errors: string[];
};

const communityEventKey = "nnexorapay:onboarding-progress";

function nextStage(state: OnboardingState): Stage {
  if (state.communityStatus === "pending") return "community";
  if (!state.earningsCompleted) return "earnings";
  return null;
}

function money(value: number | string) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `₦${amount.toLocaleString("en-NG")}`
    : null;
}

async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...options });
  const body = (await response.json()) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(body.error ?? `Could not load ${path}`);
  }
  return body;
}

export default function FirstLoginOnboarding() {
  const router = useRouter();
  const [activeStage, setActiveStage] = useState<Stage>(null);
  const [guideOnly, setGuideOnly] = useState(false);
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState("");
  const [communities, setCommunities] = useState<Community[] | null>(null);
  const [communityCount, setCommunityCount] = useState(0);
  const [communityError, setCommunityError] = useState("");
  const [saving, setSaving] = useState(false);
  const [earnings, setEarnings] = useState<EarningsDetails>({
    tasks: null,
    tapEarn: null,
    withdrawal: null,
    loading: true,
    errors: [],
  });
  const guideOnlyRef = useRef(false);
  const savingRef = useRef(false);
  const communityController = useRef<AbortController | null>(null);

  const refreshProgress = useCallback(async () => {
    try {
      const body = await fetchJson<{ state: OnboardingState }>(
        "/api/me/onboarding",
      );
      setProgressError("");
      if (!guideOnlyRef.current) setActiveStage(nextStage(body.state));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not load onboarding";
      console.error("[Onboarding] Failed to load progress", error);
      setProgressError(message);
    } finally {
      setProgressLoading(false);
    }
  }, []);

  const refreshCommunities = useCallback(async () => {
    communityController.current?.abort();
    const controller = new AbortController();
    communityController.current = controller;
    try {
      const response = await fetch("/api/me/communities", {
        cache: "no-store",
        signal: controller.signal,
      });
      const body = (await response.json()) as {
        error?: string;
        communities?: Community[];
        follows?: Array<{ community_slug: string }>;
      };
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load communities");
      }
      setCommunities(body.communities ?? []);
      setCommunityCount(body.follows?.length ?? 0);
      setCommunityError("");
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof Error ? error.message : "Could not load communities";
      console.error("[Onboarding] Failed to load communities", error);
      setCommunityError(message);
    }
  }, []);

  const refreshEarningsDetails = useCallback(async () => {
    const [tasksResult, tapResult, settingsResult] = await Promise.allSettled([
      fetchJson<{ tasks?: Task[] }>("/api/tasks"),
      fetchJson<{ status?: TapEarnStatus }>("/api/me/tap-earn"),
      fetchJson<{
        settings?: {
          minimumWithdrawal?: number | string;
          withdrawalFeePercent?: number | string;
          processingTime?: string;
        };
        errors?: { settings?: string };
      }>("/api/catalog"),
    ]);

    const errors: string[] = [];
    let tasks: Task[] | null = null;
    let tapEarn: TapEarnStatus | null = null;
    let withdrawal: EarningsDetails["withdrawal"] = null;

    if (tasksResult.status === "fulfilled") {
      tasks = tasksResult.value.tasks ?? [];
    } else {
      errors.push("Current task details are unavailable.");
      console.error("[Onboarding] Failed to load tasks", tasksResult.reason);
    }

    if (tapResult.status === "fulfilled") {
      tapEarn = tapResult.value.status ?? null;
    } else {
      errors.push("Current Tap & Earn details are unavailable.");
      console.error(
        "[Onboarding] Failed to load Tap & Earn details",
        tapResult.reason,
      );
    }

    if (settingsResult.status === "fulfilled") {
      const { settings, errors: catalogErrors } = settingsResult.value;
      if (catalogErrors?.settings) {
        errors.push("Current withdrawal settings are unavailable.");
      } else if (settings) {
        const minimum = Number(settings.minimumWithdrawal);
        const fee = Number(settings.withdrawalFeePercent);
        withdrawal = {
          minimumWithdrawal:
            Number.isFinite(minimum) && minimum > 0 ? minimum : null,
          withdrawalFeePercent:
            Number.isFinite(fee) && fee >= 0 && fee <= 100 ? fee : null,
          processingTime:
            typeof settings.processingTime === "string" &&
            settings.processingTime.trim()
              ? settings.processingTime.trim()
              : null,
        };
      }
    } else {
      errors.push("Current withdrawal settings are unavailable.");
      console.error(
        "[Onboarding] Failed to load withdrawal settings",
        settingsResult.reason,
      );
    }

    setEarnings({ tasks, tapEarn, withdrawal, loading: false, errors });
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void refreshProgress();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [refreshProgress]);

  useEffect(() => {
    if (activeStage !== "community") return;
    const timeout = window.setTimeout(
      () => void refreshCommunities(),
      0,
    );
    return () => {
      window.clearTimeout(timeout);
      communityController.current?.abort();
    };
  }, [activeStage, refreshCommunities]);

  useEffect(() => {
    if (activeStage !== "earnings") return;
    const timeout = window.setTimeout(
      () => void refreshEarningsDetails(),
      0,
    );
    return () => window.clearTimeout(timeout);
  }, [activeStage, refreshEarningsDetails]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === communityEventKey &&
        !savingRef.current &&
        !guideOnlyRef.current
      ) {
        void refreshProgress();
      }
    };
    const handleFocus = () => {
      if (
        document.visibilityState === "visible" &&
        !savingRef.current &&
        !guideOnlyRef.current
      ) {
        void refreshProgress();
      }
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshProgress]);

  function openGuide() {
    guideOnlyRef.current = true;
    setGuideOnly(true);
    setEarnings((current) => ({ ...current, loading: true, errors: [] }));
    setActiveStage("community");
  }

  function closeGuide() {
    guideOnlyRef.current = false;
    setGuideOnly(false);
    setActiveStage(null);
  }

  function broadcastProgressChanged() {
    try {
      window.localStorage.setItem(communityEventKey, String(Date.now()));
    } catch (error) {
      console.error("[Onboarding] Could not notify other tabs", error);
    }
  }

  async function saveCommunityStep(skipped: boolean, explore = false) {
    setSaving(true);
    savingRef.current = true;
    setProgressError("");
    try {
      const { state } = await fetchJson<{ state: OnboardingState }>(
        "/api/me/onboarding",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stage: "community", skipped }),
        },
      );
      guideOnlyRef.current = false;
      setGuideOnly(false);
      setEarnings((current) => ({ ...current, loading: true, errors: [] }));
      setActiveStage(nextStage(state));
      broadcastProgressChanged();
      if (explore) router.push("/community");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not save progress";
      console.error("[Onboarding] Failed to save community step", error);
      setProgressError(message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function completeEarningsGuide() {
    if (guideOnly) {
      closeGuide();
      return;
    }

    setSaving(true);
    savingRef.current = true;
    setProgressError("");
    try {
      const { state } = await fetchJson<{ state: OnboardingState }>(
        "/api/me/onboarding",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stage: "earnings" }),
        },
      );
      setActiveStage(nextStage(state));
      broadcastProgressChanged();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not save progress";
      console.error("[Onboarding] Failed to save earnings step", error);
      setProgressError(message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const communitiesToShow = communities?.slice(0, 3) ?? [];
  const taskPreviews = (earnings.tasks ?? [])
    .filter((task) => Number.isFinite(Number(task.reward_amount)))
    .slice(0, 2);
  const withdrawalMinimum =
    earnings.withdrawal?.minimumWithdrawal !== null &&
    earnings.withdrawal?.minimumWithdrawal !== undefined
      ? money(earnings.withdrawal.minimumWithdrawal)
      : null;
  const withdrawalFee =
    earnings.withdrawal?.withdrawalFeePercent !== null &&
    earnings.withdrawal?.withdrawalFeePercent !== undefined
      ? `${earnings.withdrawal.withdrawalFeePercent}%`
      : null;

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        <Button
          type="button"
          variant="outline"
          onClick={openGuide}
          className="h-10 border-[#1E4A7A] bg-[#0B1E3F] px-3 text-xs font-bold text-slate-200 hover:bg-[#102954]"
        >
          <BookOpenText size={16} />
          <span className="hidden sm:inline">How it works</span>
          <span className="sm:hidden">Guide</span>
        </Button>
        {progressError && !activeStage && (
          <div
            role="alert"
            className="max-w-56 text-right text-[10px] text-red-200"
          >
            {progressError}
            <button
              type="button"
              onClick={() => void refreshProgress()}
              className="ml-1 font-bold underline"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      <Dialog
        open={activeStage !== null}
        onOpenChange={(open) => {
          if (!open) closeGuide();
        }}
      >
        {activeStage && (
          <DialogContent
            showCloseButton={false}
            className="flex max-h-[88dvh] flex-col overflow-hidden border border-[#1E4A7A] bg-[#07172F] p-0 text-slate-100 sm:max-w-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1E4A7A]/70 px-5 py-4 sm:px-7">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#14E5A5]">
                  {activeStage === "community" ? "Step 1 of 2" : "Step 2 of 2"}
                </p>
                <DialogTitle className="mt-1 text-xl font-black text-white sm:text-2xl">
                  {activeStage === "community"
                    ? "Welcome to NnexoraPay"
                    : "How earning works"}
                </DialogTitle>
                <DialogDescription className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                  {activeStage === "community"
                    ? "Start by exploring the communities available to you. You can browse or join them before moving on to the earning guide."
                    : "Here are the current ways to earn and the account rules to know before making a withdrawal."}
                </DialogDescription>
              </div>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close guide"
                  className="shrink-0 text-slate-300 hover:bg-white/10 hover:text-white"
                  onClick={closeGuide}
                >
                  <span aria-hidden="true">×</span>
                </Button>
              </DialogClose>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
              {activeStage === "community" ? (
                <>
                  {progressError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-100"
                    >
                      {progressError}
                    </p>
                  )}
                  {communityError && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-100"
                    >
                      <span>{communityError}</span>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void refreshCommunities()}
                        className="h-8 border-amber-200/30 px-3 text-xs text-amber-100"
                      >
                        Retry
                      </Button>
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#14E5A5]/20 bg-[#0B1E3F] p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                        <Users size={20} />
                      </span>
                      <div>
                        <h2 className="font-black text-white">
                          Find your community
                        </h2>
                        <p className="mt-1 text-sm leading-6 text-slate-300">
                          Communities are managed by the NnexoraPay team. Visit
                          the Community page to open a group and follow it in
                          your account.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      {communitiesToShow.length ? (
                        communitiesToShow.map((community) => (
                          <div
                            key={community.slug}
                            className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172F] px-3 py-2.5"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="truncate text-sm font-bold text-white">
                                {community.name}
                              </p>
                              <span className="shrink-0 rounded-full bg-[#2563EB]/15 px-2 py-1 text-[10px] font-bold capitalize text-blue-200">
                                {community.platform}
                              </span>
                            </div>
                            {community.description && (
                              <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-400">
                                {community.description}
                              </p>
                            )}
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172F] p-3 text-sm text-slate-400">
                          {communities === null
                            ? "Loading published communities…"
                            : "No published communities are available right now. You can still continue or skip this step."}
                        </p>
                      )}
                    </div>
                    <p className="mt-3 text-xs text-slate-400">
                      {communityCount
                        ? `You are following ${communityCount} ${communityCount === 1 ? "community" : "communities"}.`
                        : "Following a community is optional and does not change your account balance."}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1E4A7A]/60 bg-[#0B1E3F]/70 p-4">
                    <div className="flex items-start gap-3">
                      <CircleHelp
                        size={18}
                        className="mt-0.5 shrink-0 text-blue-300"
                      />
                      <p className="text-sm leading-6 text-slate-300">
                        Your community choices do not automatically enroll you
                        in an earning activity. Review each activity and its
                        current terms before participating.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {progressError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-100"
                    >
                      {progressError}
                    </p>
                  )}

                  {earnings.errors.length > 0 && (
                    <p
                      role="status"
                      className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-100"
                    >
                      Some live activity details could not be loaded. Open the
                      linked activity pages for current information.
                    </p>
                  )}

                  <section className="space-y-3" aria-label="Earning activities">
                    <ActivityCard
                      icon={<Gift size={19} />}
                      title="Daily tasks"
                      description="Choose an active task, follow its instructions, and submit it. Task rewards are credited after administrator review and approval."
                      href="/tasks"
                    >
                      {earnings.loading ? (
                        <p className="text-xs text-slate-400">
                          Loading active task rewards…
                        </p>
                      ) : taskPreviews.length ? (
                        <div className="space-y-1.5">
                          {taskPreviews.map((task) => (
                            <p
                              key={task.id}
                              className="flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="truncate text-slate-300">
                                {task.title}
                              </span>
                              <span className="shrink-0 font-black text-[#14E5A5]">
                                {money(task.reward_amount)}
                              </span>
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Rewards for available tasks are shown on each task.
                        </p>
                      )}
                    </ActivityCard>

                    <ActivityCard
                      icon={<Coins size={19} />}
                      title="Tap & Earn"
                      description="Claim the configured reward when it is available. The app enforces the displayed claim interval and daily limit."
                      href="/tap-earn"
                    >
                      {earnings.loading ? (
                        <p className="text-xs text-slate-400">
                          Loading current Tap & Earn settings…
                        </p>
                      ) : earnings.tapEarn?.enabled ? (
                        <p className="text-xs font-bold text-[#14E5A5]">
                          {money(earnings.tapEarn.rewardAmount)} per claim ·{" "}
                          {earnings.tapEarn.dailyLimit} daily{" "}
                          {earnings.tapEarn.dailyLimit === 1 ? "claim" : "claims"}
                        </p>
                      ) : earnings.tapEarn ? (
                        <p className="text-xs text-slate-400">
                          Tap & Earn is currently paused.
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Check the activity page for current availability and
                          reward settings.
                        </p>
                      )}
                    </ActivityCard>

                    <ActivityCard
                      icon={<Gift size={19} />}
                      title="Spin & Win"
                      description="The game uses its currently configured outcomes. A spin may award cash, bonus spins, or no prize; a cash reward is not guaranteed."
                      href="/spin"
                    >
                      <p className="text-xs text-slate-400">
                        Available spins and outcomes are shown in the game.
                      </p>
                    </ActivityCard>

                    <ActivityCard
                      icon={<Users size={19} />}
                      title="Referrals"
                      description="Share your referral code. Current bonus amounts and credited rewards are shown with your referral activity."
                      href="/referrals"
                    >
                      <p className="text-xs text-slate-400">
                        Referral terms and reward status can be reviewed before
                        inviting friends.
                      </p>
                    </ActivityCard>

                    <ActivityCard
                      icon={<TrendingUp size={19} />}
                      title="Investment plans"
                      description="Plans show their amount, projected return, duration, and risk disclosure. Payment is verified before an order becomes active; projections are estimates, not guarantees."
                      href="/investments"
                    >
                      <p className="text-xs text-slate-400">
                        Review the plan details and risk disclosure before
                        deciding whether to invest.
                      </p>
                    </ActivityCard>
                  </section>

                  <section className="rounded-2xl border border-[#2563EB]/25 bg-[#0B1E3F] p-4">
                    <div className="flex items-start gap-3">
                      <WalletCards
                        size={19}
                        className="mt-0.5 shrink-0 text-blue-300"
                      />
                      <div className="space-y-2">
                        <h2 className="font-black text-white">
                          Balances and withdrawals
                        </h2>
                        <p className="text-sm leading-6 text-slate-300">
                          Earned and promotional balances are tracked
                          separately. You can review wallet activity and
                          transaction status in History.
                        </p>
                        <p className="text-sm leading-6 text-slate-300">
                          Withdrawals use your earned balance and must meet the
                          current minimum
                          {withdrawalMinimum ? ` of ${withdrawalMinimum}` : ""}
                          {withdrawalFee
                            ? `; the configured fee is ${withdrawalFee}`
                            : ""}
                          . You also need an eligible membership (Starter and
                          Basic plans are not eligible), a valid withdrawal
                          key, bank details, and proof of the separately paid
                          withdrawal fee.
                        </p>
                        {earnings.withdrawal?.processingTime && (
                          <p className="text-xs text-slate-400">
                            Current configured processing time:{" "}
                            {earnings.withdrawal.processingTime}.
                          </p>
                        )}
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-[#1E4A7A]/70 bg-[#0B1E3F]/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              {activeStage === "community" ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving || guideOnly}
                    onClick={() => void saveCommunityStep(true)}
                    className="text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    Skip for now
                  </Button>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => {
                        if (guideOnly) {
                          router.push("/community");
                        } else {
                          void saveCommunityStep(false, true);
                        }
                      }}
                      className="border-[#1E4A7A] text-slate-100 hover:bg-white/10"
                    >
                      {saving && <LoaderCircle className="animate-spin" />}
                      Explore communities
                    </Button>
                    <Button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        guideOnly
                          ? (() => {
                              setEarnings((current) => ({
                                ...current,
                                loading: true,
                                errors: [],
                              }));
                              setActiveStage("earnings");
                            })()
                          : void saveCommunityStep(false)
                      }
                      className="bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                    >
                      Continue to earning guide
                      <ArrowRight size={16} />
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setActiveStage("community")}
                    className="text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    Back to communities
                  </Button>
                  <Button
                    type="button"
                    disabled={saving || (progressLoading && !guideOnly)}
                    onClick={() => void completeEarningsGuide()}
                    className="bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                  >
                    {saving ? (
                      <LoaderCircle className="animate-spin" />
                    ) : guideOnly ? (
                      <Check size={16} />
                    ) : null}
                    {guideOnly ? "Done" : "Finish guide"}
                  </Button>
                </>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function ActivityCard({
  icon,
  title,
  description,
  href,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F] p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-black text-white">{title}</h2>
            <Link
              href={href}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#14E5A5] hover:underline"
            >
              Open <ArrowRight size={13} />
            </Link>
          </div>
          <p className="mt-1 text-sm leading-6 text-slate-300">
            {description}
          </p>
          <div className="mt-3 border-t border-[#1E4A7A]/50 pt-3">
            {children}
          </div>
        </div>
      </div>
    </article>
  );
}
