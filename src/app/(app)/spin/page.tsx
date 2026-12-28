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

function validColor(color: string) {
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color : "#2563EB";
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
  const wheelGradient = options.length
    ? `conic-gradient(${options.map((option, index) => `${validColor(option.color)} ${index * segmentAngle}deg ${(index + 1) * segmentAngle}deg`).join(", ")})`
    : "conic-gradient(#1E4A7A 0deg 360deg)";

  async function refreshPlayerStateAfterSpin() {
    try {
      await loadData();
    } catch (refreshError) {
      console.error(
        "[Spin & Win] Failed to refresh player state after a spin",
        refreshError,
      );
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "The spin completed, but your game state could not be refreshed.",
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
    <div className="space-y-5">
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

          <section className="mx-auto w-full max-w-xl">
            <div className="rounded-3xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Spins left
                  </p>
                  <p className="mt-1 text-3xl font-black text-white">
                    {spinsRemaining}
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="rounded-lg bg-[#14E5A5]/10 px-2.5 py-1.5 text-center">
                    <p className="text-[9px] font-black uppercase text-[#14E5A5]">
                      Standard
                    </p>
                    <p className="text-sm font-black text-white">
                      {standardRemaining}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#8B5CF6]/10 px-2.5 py-1.5 text-center">
                    <p className="text-[9px] font-black uppercase text-[#C4B5FD]">
                      Bonus
                    </p>
                    <p className="text-sm font-black text-white">
                      {bonusRemaining}
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative mx-auto mt-6 aspect-square w-full max-w-[360px]">
                <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 border-x-[12px] border-t-[20px] border-x-transparent border-t-[#FBBF24] drop-shadow-lg" />
                <div
                  onTransitionEnd={finishAnimation}
                  role="group"
                  aria-label="Spin wheel outcomes"
                  className="absolute inset-2 rounded-full border-[8px] border-[#0B1E3F] shadow-[0_0_35px_rgba(20,229,165,0.16)]"
                  style={{
                    background: wheelGradient,
                    transform: `rotate(${rotation}deg)`,
                    transition:
                      spinning && pendingResult
                        ? "transform 4.5s cubic-bezier(0.12,0.72,0.12,1)"
                        : "none",
                  }}
                >
                  {options.map((option, index) => (
                    <span
                      key={`divider-${option.id}`}
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 h-px w-1/2 origin-left bg-white/45"
                      style={{
                        transform: `rotate(${-90 + index * segmentAngle}deg)`,
                      }}
                    />
                  ))}
                  {options.map((option, index) => {
                    const angle =
                      ((index + 0.5) * segmentAngle - 90) * (Math.PI / 180);
                    const labelRadius = options.length >= 10 ? 35 : 34;
                    const labelWidth =
                      options.length >= 10
                        ? "18%"
                        : options.length >= 7
                          ? "22%"
                          : options.length >= 5
                            ? "26%"
                            : "30%";
                    const left = 50 + Math.cos(angle) * labelRadius;
                    const top = 50 + Math.sin(angle) * labelRadius;

                    return (
                      <div
                        key={option.id}
                        className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-md text-center leading-tight text-black drop-shadow-md"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: labelWidth,
                        }}
                      >
                        <p
                          className={`truncate font-black ${
                            options.length >= 10 ? "text-[12px]" : "text-[13px]"
                          }`}
                        >
                          {option.label}
                        </p>
                        <p
                          className={`mt-0.5 truncate font-bold text-black ${
                            options.length >= 10 ? "text-[10px]" : "text-[12px]"
                          }`}
                        >
                          {optionRewardText(option)}
                        </p>
                      </div>
                    );
                  })}
                  {options.length > 0 ? (
                    <div className="absolute left-1/2 top-1/2 z-20 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#0B1E3F] bg-[#14E5A5] text-[#020B1A] shadow-xl">
                      <Sparkles size={20} />
                    </div>
                  ) : (
                    <p className="absolute inset-0 z-20 grid place-items-center text-xs font-bold text-white">
                      No outcomes available
                    </p>
                  )}
                </div>
              </div>

              <Button
                onClick={() => void spin()}
                disabled={!gameEnabled || spinsRemaining <= 0 || spinning}
                className="mt-6 h-11 w-full rounded-xl bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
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
                  className="mt-3 rounded-xl border border-[#14E5A5]/25 bg-[#14E5A5]/[0.07] p-3 text-center"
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
            </div>
          </section>

          <section className="mx-auto w-full max-w-xl rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4">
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
