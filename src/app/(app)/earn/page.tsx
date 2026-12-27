import Link from "next/link";
import { ArrowRight, Gamepad2, Timer } from "lucide-react";

export default function EarnPage() {
  return (
    <div className="space-y-5">
      <section>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
          Earn rewards
        </p>
        <h1 className="mt-1 text-2xl font-black text-white">Choose how to earn</h1>
        <p className="mt-2 text-sm text-slate-400">
          Explore the ways you can earn with NnexoraPay.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/spin"
          className="group rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 transition hover:-translate-y-0.5 hover:border-[#14E5A5]/40"
        >
          <span className="grid size-11 place-items-center rounded-xl bg-violet-400/10 text-violet-300">
            <Gamepad2 size={21} />
          </span>
          <h2 className="mt-4 text-lg font-black text-white">Spin &amp; Win</h2>
          <p className="mt-1 text-sm text-slate-400">
            Try your available spins for a chance at rewards.
          </p>
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#14E5A5]">
            Open Spin &amp; Win
            <ArrowRight size={15} className="transition group-hover:translate-x-1" />
          </span>
        </Link>

        <Link
          href="/tap-earn"
          className="group rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 transition hover:-translate-y-0.5 hover:border-[#14E5A5]/40"
        >
          <span className="grid size-11 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
            <Timer size={21} />
          </span>
          <h2 className="mt-4 text-lg font-black text-white">Tap &amp; Earn</h2>
          <p className="mt-1 text-sm text-slate-400">
            Claim timed rewards when your next claim is available.
          </p>
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#14E5A5]">
            Open Tap &amp; Earn
            <ArrowRight size={15} className="transition group-hover:translate-x-1" />
          </span>
        </Link>
      </section>
    </div>
  );
}
