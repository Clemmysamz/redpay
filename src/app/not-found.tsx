import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The page you requested could not be found on NnexoraPay.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <main
      aria-labelledby="not-found-title"
      className="relative min-h-screen overflow-hidden bg-[#020B1A] text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_8%,rgba(37,99,235,0.25),transparent_36rem)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-[38%] h-80 w-80 rounded-full bg-[#14E5A5]/[0.06] blur-3xl"
      />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between border-b border-white/10 py-5">
          <Link
            href="/"
            aria-label="NnexoraPay home"
            className="flex items-center gap-3"
          >
            <Image
              src="/logo.png"
              alt=""
              aria-hidden="true"
              width={60}
              height={40}
              className="h-10 w-[60px] shrink-0 rounded-xl object-contain"
            />
            <span>
              <span className="block text-lg font-black tracking-tight">
                NNEXORAPAY
              </span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">
                EARN • PAY • GROW
              </span>
            </span>
          </Link>
          <Link
            href="/login"
            className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-300 transition hover:text-white"
          >
            Sign in
          </Link>
        </header>

        <section className="grid flex-1 items-center gap-12 py-14 md:grid-cols-[1.05fr_0.95fr] md:py-20">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-3 py-1.5 text-xs font-bold text-[#5df0c0]">
              <Compass size={15} aria-hidden="true" />
              Page not found
            </div>
            <h1
              id="not-found-title"
              className="mt-6 text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl"
            >
              Looks like this page took a{" "}
              <span className="text-[#14E5A5]">wrong turn.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              The address may be incorrect, or the page may have moved. Let’s
              get you back to a familiar place.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                className="h-11 rounded-xl bg-[#14E5A5] px-5 font-black text-[#020B1A] hover:bg-[#2ff0b6]"
              >
                <Link href="/">
                  <ArrowLeft size={17} aria-hidden="true" />
                  Return to home
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-xl border-[#1E4A7A]/70 bg-[#0B1E3F]/60 px-5 font-bold text-slate-100 hover:bg-[#0E234A]"
              >
                <Link href="/login">
                  Sign in
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div
              aria-hidden="true"
              className="absolute inset-10 rounded-full bg-[#2563EB]/20 blur-3xl"
            />
            <div className="relative overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#0E234A]/95 to-[#07172F]/95 p-7 shadow-2xl shadow-black/30 sm:p-10">
              <div
                aria-hidden="true"
                className="absolute -right-12 -top-12 h-40 w-40 rounded-full border border-[#14E5A5]/10"
              />
              <div
                aria-hidden="true"
                className="absolute -right-5 -top-5 h-28 w-28 rounded-full border border-[#14E5A5]/10"
              />
              <p className="relative text-xs font-black uppercase tracking-[0.2em] text-slate-400">
                Error code
              </p>
              <p
                aria-hidden="true"
                className="relative mt-3 bg-gradient-to-b from-[#5df0c0] to-[#14E5A5]/40 bg-clip-text text-[clamp(7rem,22vw,12rem)] font-black leading-none tracking-[-0.09em] text-transparent"
              >
                404
              </p>
              <div className="relative mt-5 flex items-center gap-3 border-t border-[#1E4A7A]/60 pt-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Compass size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-black text-white">
                    Nothing at this address
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Your next step is just one click away.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-slate-500 sm:flex-row">
          <span>NnexoraPay</span>
          <Link
            href="/"
            className="font-bold text-slate-400 transition hover:text-[#14E5A5]"
          >
            Back to the homepage
          </Link>
        </footer>
      </div>
    </main>
  );
}
