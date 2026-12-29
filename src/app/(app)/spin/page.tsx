"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type TransitionEvent,
} from "react";
import { Clock3, RotateCw, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  formatNgn,
  type SpinHistoryEntry,
  type SpinOption,
  type SpinSettings,
  type SpinUserState,
} from "@/lib/redpay-feature-types";
import { toast } from "sonner";

const HISTORY_LIMIT = 12;

function spinTokenFor(userId: string) {
  const key = `redpay:spin:${userId}`;
  let token = window.sessionStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    window.sessionStorage.setItem(key, token);
  }
  return { key, token };
}

function rewardText(
  entry: Pick<
    SpinHistoryEntry,
    "outcome_type" | "cash_amount_ngn" | "extra_spins"
  >,
) {
  if (entry.outcome_type === "cash") return formatNgn(entry.cash_amount_ngn);
  if (entry.outcome_type === "extra_spins")
    return `${entry.extra_spins} bonus ${entry.extra_spins === 1 ? "spin" : "spins"}`;
  return "No prize this time";
}

function optionRewardText(option: SpinOption) {
  if (option.outcome_type === "cash") return formatNgn(option.cash_amount_ngn);
  if (option.outcome_type === "extra_spins") {
    return `+${option.extra_spins} ${option.extra_spins === 1 ? "spin" : "spins"}`;
  }
  return "No prize";
}

export default function SpinPage() {
  const client = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState("");
  const [settings, setSettings] = useState<SpinSettings | null>(null);
  const [options, setOptions] = useState<SpinOption[]>([]);
  const [userState, setUserState] = useState<SpinUserState | null>(null);
  const [history, setHistory] = useState<SpinHistoryEntry[]>([]);
  const [lastResult, setLastResult] = useState<SpinHistoryEntry | null>(null);
  const [pendingResult, setPendingResult] = useState<SpinHistoryEntry | null>(
    null,
  );
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    if (!client) return;

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) {
      console.error("[Spin & Win] Failed to verify user session", userError);
      setError(userError.message);
      setLoading(false);
      return;
    }
    if (!userData.user) {
      setError("Sign in again to play Spin & Win.");
      setLoading(false);
      return;
    }

    const currentUserId = userData.user.id;
    setUserId(currentUserId);
    setLoading(true);
    const [settingsResult, optionsResult, stateResult, historyResult] =
      await Promise.all([
        client.from("spin_settings").select("*").limit(1).maybeSingle(),
        client
          .from("spin_options")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        client
          .from("spin_user_state")
          .select("*")
          .eq("user_id", currentUserId)
          .maybeSingle(),
        client
          .from("spin_history")
          .select("*")
          .eq("user_id", currentUserId)
          .order("created_at", { ascending: false })
          .limit(HISTORY_LIMIT),
      ]);
    const loadError =
      settingsResult.error ??
      optionsResult.error ??
      stateResult.error ??
      historyResult.error;
    if (loadError) {
      console.error(
        "[Spin & Win] Failed to load game or player state",
        loadError,
      );
      setError(loadError.message);
      setLoading(false);
      return;
    }

    setSettings(settingsResult.data as SpinSettings | null);
    setOptions((optionsResult.data ?? []) as SpinOption[]);
    setUserState(stateResult.data as SpinUserState | null);
    setHistory((historyResult.data ?? []) as SpinHistoryEntry[]);
    setLoadedAt(Date.now());
    setError("");
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const now = loadedAt;
  const periodExpired = Boolean(
    userState &&
    settings &&
    new Date(userState.window_started_at).getTime() +
      settings.reset_hours * 60 * 60 * 1000 <=
      now,
  );
  const usedStandardSpins = periodExpired
    ? 0
    : (userState?.standard_spins_used ?? 0);
  const standardRemaining = Math.max(
    0,
    (settings?.standard_spins ?? 0) - usedStandardSpins,
  );
  const bonusRemaining = userState?.bonus_spins ?? 0;
  const spinsRemaining = standardRemaining + bonusRemaining;
  const gameEnabled = Boolean(settings?.is_enabled && options.length);
  const segmentAngle = options.length ? 360 / options.length : 360;
  const wheelColors = [
    "#174B72",
    "#55358A",
    "#087D78",
    "#A45C20",
    "#304D9A",
    "#8B376B",
    "#16705C",
    "#65469E",
    "#96651E",
    "#245B87",
  ];
  const wheelGradient = options.length
    ? `conic-gradient(${options
        .map(
          (_, index) => {
            const start = index * segmentAngle;
            const end = (index + 1) * segmentAngle;
            return `${wheelColors[index % wheelColors.length]} ${start}deg ${end}deg`;
          },
        )
        .join(", ")})`
    : "conic-gradient(#174B72 0deg 360deg)";

  async function refreshPlayerStateAfterSpin() {
    if (!client) {
      setSpinning(false);
      return;
    }

    try {
      const { data: state, error: stateError } = await client
        .from("spin_user_state")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (stateError) throw stateError;

      setUserState(state as SpinUserState | null);
      setLoadedAt(Date.now());
      setError("");
    } catch (refreshError) {
      console.error(
        "[Spin & Win] Failed to update player state after a spin",
        refreshError,
      );
      toast.error(
        "The spin completed, but your game state could not be refreshed.",
      );
    } finally {
      setSpinning(false);
    }
  }

  async function spin() {
    if (!client || !userId || spinning || !gameEnabled || spinsRemaining <= 0)
      return;
    setSpinning(true);
    setLastResult(null);
    setPendingResult(null);

    const { key, token } = spinTokenFor(userId);
    try {
      const { error: rpcError } = await client.rpc("spin_and_win", {
        p_request_token: token,
      });
      if (rpcError) throw rpcError;

      const { data: result, error: historyError } = await client
        .from("spin_history")
        .select("*")
        .eq("request_token", token)
        .single();
      if (historyError) throw historyError;

      const entry = result as SpinHistoryEntry;
      window.sessionStorage.removeItem(key);
      void fetch("/api/me/notifications/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestToken: token }),
      }).then((response) => {
        if (!response.ok) {
          console.error("[Spin & Win] Spin succeeded, but its notification could not be saved.", response.status);
        }
      }).catch((notificationError: unknown) => {
        console.error("[Spin & Win] Spin succeeded, but its notification request failed.", notificationError);
      });
      setHistory((current) =>
        [entry, ...current.filter((item) => item.id !== entry.id)].slice(
          0,
          HISTORY_LIMIT,
        ),
      );
      const optionIndex = options.findIndex(
        (option) =>
          option.id === entry.option_id || option.label === entry.outcome_label,
      );
      if (optionIndex < 0) {
        setLastResult(entry);
        await refreshPlayerStateAfterSpin();
        return;
      }

      const targetAngle =
        (360 - (optionIndex + 0.5) * segmentAngle + 360) % 360;
      const currentAngle = ((rotation % 360) + 360) % 360;
      const delta = (targetAngle - currentAngle + 360) % 360;
      setPendingResult(entry);
      setRotation(rotation + 5 * 360 + (delta === 0 ? 360 : delta));
    } catch (spinError) {
      console.error("[Spin & Win] The spin request failed", spinError);
      toast.error(
        spinError instanceof Error
          ? spinError.message
          : "Could not spin right now. Please try again.",
      );
      setSpinning(false);
    }
  }

  function finishAnimation(event: TransitionEvent<HTMLDivElement>) {
    if (event.propertyName !== "transform" || !pendingResult) return;
    setLastResult(pendingResult);
    setPendingResult(null);
    toast.success(
      `${pendingResult.outcome_label}: ${rewardText(pendingResult)}`,
    );
    void refreshPlayerStateAfterSpin();
  }

  const resetAt =
    userState && settings
      ? new Date(
          new Date(userState.window_started_at).getTime() +
            settings.reset_hours * 60 * 60 * 1000,
        )
      : null;

  if (!client) {
    return (
      <p
        role="alert"
        className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200"
      >
        Supabase is not configured for this application.
      </p>
    );
  }

  return (
    <div className="space-y-5 p-2">
      <header>
        <h1 className="text-2xl font-black text-white sm:text-3xl">
          Spin &amp; Win
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Spin the wheel for a chance to win.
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

      {loading ? (
        <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-4 text-sm text-slate-400">
          Loading Spin &amp; Win…
        </p>
      ) : (
        <>
          {!settings && (
            <p
              role="alert"
              className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80"
            >
              Spin &amp; Win is not configured yet.
            </p>
          )}
          {settings && !settings.is_enabled && (
            <p
              role="status"
              className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80"
            >
              Spin &amp; Win is paused.
            </p>
          )}

          <section className="mx-auto grid w-full max-w-5xl items-center gap-6 md:grid-cols-[minmax(0,1fr)_260px] md:gap-10">
            <div className="relative mt-10 mx-auto w-80 max-w-[420px]">
              <div className="relative mx-auto aspect-square w-full">
                <div className="absolute inset-0 rounded-full border-[3px] border-[#14E5A5] p-[7px] shadow-[0_0_35px_rgba(20,229,165,0.14),0_12px_35px_rgba(0,0,0,0.35)]">
                  <div className="h-full w-full rounded-full border border-[#9FF5DB]/40 p-[5px]">
                    <div className="h-full w-full rounded-full border border-white/10" />
                  </div>
                </div>

                <div className="absolute -top-2 left-1/2 z-40 -translate-x-1/2">
                  <div className="relative flex flex-col items-center">
                    <div className="h-0 w-0 border-x-[15px] border-t-[29px] border-x-transparent border-t-[#F4C96B] drop-shadow-[0_4px_8px_rgba(244,201,107,0.55)]" />
                    <div className="-mt-[5px] size-3 rounded-full border-2 border-[#FFF1C5] bg-[#D5A94D]" />
                  </div>
                </div>

                <div
                  onTransitionEnd={finishAnimation}
                  role="group"
                  aria-label="Spin wheel outcomes"
                  className="absolute inset-[17px] overflow-hidden rounded-full border-[3px] border-[#14E5A5]/80 shadow-[inset_0_0_30px_rgba(0,0,0,0.35)]"
                  style={{
                    background: wheelGradient,
                    transform: `rotate(${rotation}deg)`,
                    transition:
                      spinning && pendingResult
                        ? "transform 4.8s cubic-bezier(0.12,0.72,0.12,1)"
                        : "none",
                  }}
                >
                  {options.map((option, index) => (
                    <span
                      key={`divider-${option.id}`}
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 h-px w-1/2 origin-left bg-white/25"
                      style={{
                        transform: `rotate(${-90 + index * segmentAngle}deg)`,
                      }}
                    />
                  ))}

                  {options.map((option, index) => {
                    const angle =
                      ((index + 0.5) * segmentAngle - 90) * (Math.PI / 180);
                    const radius = 34;
                    const labelWidth =
                      options.length >= 10
                        ? "18%"
                        : options.length >= 7
                          ? "23%"
                          : options.length >= 5
                            ? "27%"
                            : "32%";
                    const left = 50 + Math.cos(angle) * radius;
                    const top = 50 + Math.sin(angle) * radius;
                    const labelTilt = index % 2 === 0 ? -38 : 38;

                    return (
                      <div
                        key={option.id}
                        className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: labelWidth,
                        }}
                      >
                        <div
                          className="flex flex-col items-center justify-center text-center"
                          style={{
                            transform: `rotate(${-rotation + labelTilt}deg)`,
                          }}
                        >
                          <span
                            className={`max-w-full truncate rounded-full border border-white/20 px-2 py-0.5 font-bold uppercase tracking-wider text-white shadow-sm ${
                              options.length >= 10
                                ? "text-[8px]"
                                : "text-[9px]"
                            }`}
                            title={option.label}
                          >
                            {option.label}
                          </span>
                          <span
                            className={`mt-1 max-w-full truncate font-black leading-tight text-[#FFE5A0] drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] ${
                              options.length >= 10
                                ? "text-[10px]"
                                : "text-[12px]"
                            }`}
                            title={optionRewardText(option)}
                          >
                            {optionRewardText(option)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {options.length > 0 ? (
                    <div className="absolute left-1/2 top-1/2 z-30 grid size-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[5px] border-[#E6C477] shadow-[0_5px_25px_rgba(0,0,0,0.55)]">
                      <div className="grid size-[57px] place-items-center rounded-full border border-[#14E5A5]/50 shadow-[inset_0_0_15px_rgba(20,229,165,0.15)]">
                        <Sparkles
                          size={25}
                          strokeWidth={2.3}
                          className="text-[#F6D78A] drop-shadow-[0_0_8px_rgba(246,215,138,0.5)]"
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="absolute inset-0 z-20 grid place-items-center text-xs font-bold text-white">
                      No outcomes available
                    </p>
                  )}
                </div>
                <div className="pointer-events-none absolute inset-[17px] rounded-full border border-white/10" />
              </div>
            </div>

            <aside className="flex w-full flex-col justify-center space-y-5">
              <div className="flex items-end justify-between border-b border-[#315174]/40 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Spins left
                  </p>
                  <p className="mt-1 text-4xl font-black text-white">
                    {spinsRemaining}
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="text-center">
                    <p className="text-[9px] font-black uppercase tracking-wider text-[#14E5A5]">
                      Standard
                    </p>
                    <p className="mt-1 text-lg font-black text-white">
                      {standardRemaining}
                    </p>
                  </div>
                  <div className="h-10 w-px bg-[#315174]/50" />
                  <div className="text-center">
                    <p className="text-[9px] font-black uppercase tracking-wider text-[#C4B5FD]">
                      Bonus
                    </p>
                    <p className="mt-1 text-lg font-black text-white">
                      {bonusRemaining}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-center">
              <Button
                onClick={() => void spin()}
                disabled={!gameEnabled || spinsRemaining <= 0 || spinning}
                className="h-14 w-70 rounded-[30px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
              >
                <RotateCw
                  size={17}
                  className={`mr-2 ${spinning ? "animate-spin" : ""}`}
                />
                {spinning
                  ? "Spinning…"
                  : spinsRemaining <= 0
                    ? "No spins left"
                    : !gameEnabled
                      ? "Game unavailable"
                      : "Spin now"}
              </Button>
</div>
              {spinsRemaining <= 0 && resetAt && (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-slate-500">
                  <Clock3 size={13} />
                  Spins reset {resetAt.toLocaleString()}
                </p>
              )}
              {lastResult && (
                <div
                  role="status"
                  aria-live="polite"
                  className="border-l-2 border-[#14E5A5] py-1 pl-3"
                >
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#14E5A5]">
                    Your result
                  </p>
                  <p className="mt-1 font-black text-white">
                    {lastResult.outcome_label}
                  </p>
                  <p className="text-sm text-slate-300">
                    {rewardText(lastResult)}
                  </p>
                </div>
              )}
              <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
                <ShieldCheck size={13} />
                Results are selected securely by the server.
              </p>
            </aside>
          </section>

          <section className="mx-auto w-full max-w-5xl border-t border-[#315174]/40 pt-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-black text-white">Recent spins</h2>
              <span className="text-xs text-slate-500">
                {history.length} total
              </span>
            </div>
            {history.length ? (
              <ul className="mt-2 divide-y divide-[#1E4A7A]/30">
                {history.slice(0, 5).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {entry.outcome_label}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {new Date(entry.created_at).toLocaleDateString()} ·{" "}
                        {entry.used_bonus_spin ? "Bonus" : "Standard"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-black text-[#14E5A5]">
                      {rewardText(entry)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-400">
                Your results will appear here.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
