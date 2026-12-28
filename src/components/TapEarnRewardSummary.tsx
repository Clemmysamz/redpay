import { Gift, Timer } from "lucide-react";
import {
  formatTapEarnDuration,
  formatTapEarnMoney,
  type TapEarnStatus,
} from "@/hooks/use-tap-earn-status";

export default function TapEarnRewardSummary({
  status,
  loading,
  remainingSeconds,
}: {
  status: TapEarnStatus | null;
  loading: boolean;
  remainingSeconds: number;
}) {
  return (
    <div className="flex flex-wrap flex-row items-start justify-between gap-2">
      <div>
        <p className="flex items-center gap-1.5 text-[12px] font-black tracking-[0.04em] text-slate-400">
          <Gift size={14} className="text-[#14E5A5]" />
          Reward per claim
        </p>
        <p className="mt-1 text-2xl font-black text-white/80">
          {loading
            ? "—"
            : status
              ? formatTapEarnMoney(status.rewardAmount)
              : "Unavailable"}
        </p>
      </div>
      <div className="text-right">
        <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold text-slate-400">
          <Timer size={12} className="text-[#14E5A5]" />
          {status?.remainingToday ?? "—"} of {status?.dailyLimit ?? "—"} left
          today
        </p>                     
        <p className="mt-1 font-mono text-xl font-black text-white">
          {loading || !status
            ? "--:--:--"
            : formatTapEarnDuration(remainingSeconds)}
        </p>
      </div>
    </div>
  );
}
