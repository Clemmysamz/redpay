"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  CircleHelp,
  Clock3,
  Gamepad2,
  Gift,
  History,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  Play,
  ShieldAlert,
  Timer,
  TrendingUp,
  Users,
  UsersRound,
  WalletCards,
} from "lucide-react";
import type { ReactNode } from "react";
import image1 from "@/images/image1.png";
import image2 from "@/images/image2.png";
import image3 from "@/images/image3.png";
import image4 from "@/images/image4.png";
import image5 from "@/images/image5.png";
import logoImage from "@/images/logo.png";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import ApprovalNotificationModal from "@/components/ApprovalNotificationModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { installBrowserApiCache } from "@/lib/browser-api-cache";
import { toast } from "sonner";

installBrowserApiCache();

const nav = [
  { href: "/dashboard", label: "Wallet", icon: LayoutGrid },
  { href: "/tasks", label: "Tasks", icon: Gift },
  { href: "/tap-earn", label: "Tap & Earn", icon: Timer },
  { href: "/community", label: "Community", icon: UsersRound },
  { href: "/keys", label: "Buy New", icon: KeyRound },
  { href: "/videos", label: "Videos", icon: Play },
  { href: "/investments", label: "Investments", icon: TrendingUp },
  { href: "/spin", label: "Spin & Win", icon: Gamepad2 },
  { href: "/support", label: "Support", icon: CircleHelp },
  { href: "/history", label: "History", icon: History },
  { href: "/referrals", label: "Referral", icon: Users },
  { href: "/upgrade", label: "Upgrade", icon: ArrowUpRight },
  { href: "/withdraw", label: "Withdraw", icon: WalletCards },
];

type DeletionRequest = {
  status: string;
  requested_at: string;
  processed_at: string | null;
  admin_note: string;
};

function isAdministratorDeletionRestriction(error: unknown) {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    !("message" in error)
  ) {
    return false;
  }

  return (
    error.code === "P0001" &&
    error.message === "Administrator accounts cannot request self-deletion"
  );
}

export default function UserShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionStep, setDeletionStep] = useState<1 | 2>(1);
  const [deletionReason, setDeletionReason] = useState("");
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletionRequest, setDeletionRequest] =
    useState<DeletionRequest | null>(null);
  const [checkingDeletionRequest, setCheckingDeletionRequest] = useState(false);
  const [submittingDeletionRequest, setSubmittingDeletionRequest] =
    useState(false);
  const [deletionError, setDeletionError] = useState("");
  const [client] = useState(() => createClient());

  useEffect(() => {
    if (!client) {
      router.replace("/login");
      return;
    }

    let active = true;
    void client.auth.getUser().then(({ data, error }) => {
      if (active && (error || !data.user)) {
        router.replace("/login");
      }
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/login");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client, router]);

  const background =
    pathname === "/keys"
      ? 'radial-gradient(circle at top, rgba(18, 48, 107, 0.76) 0%, rgba(4, 20, 46, 0.84) 45%, rgba(2, 11, 26, 0.9) 100%), url("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSFdxqXooWq2NyP92ejx-jsZI7DI-zTWmGPwW0drCxd2w&s=10") center / cover no-repeat'
      : "radial-gradient(circle at top, #12306B 0%, #04142E 45%, #020B1A 100%)";

  async function logout() {
    if (!client) {
      toast.error("Supabase is not configured.");
      return;
    }
    setSigningOut(true);
    try {
      const { error } = await client.auth.signOut({ scope: "global" });
      if (error) throw error;
      setLogoutOpen(false);
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("[UserShell] Failed to log out", error);
      toast.error(
        error instanceof Error ? error.message : "Could not log out.",
      );
    } finally {
      setSigningOut(false);
    }
  }

  async function openDeletionRequest() {
    setDeletionOpen(true);
    setDeletionStep(1);
    setDeletionReason("");
    setDeletionConfirmation("");
    setDeletionError("");
    setCheckingDeletionRequest(true);
    try {
      if (!client) throw new Error("Supabase is not configured.");
      const {
        data: { user },
        error: userError,
      } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Sign in again to manage your account.");
      const { data, error } = await client
        .from("account_deletion_requests")
        .select("status,requested_at,processed_at,admin_note")
        .eq("user_id", user.id)
        .order("requested_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      setDeletionRequest(data as DeletionRequest | null);
    } catch (error) {
      console.error(
        "[UserShell] Failed to load account deletion request",
        error,
      );
      setDeletionError(
        error instanceof Error
          ? error.message
          : "Could not load account deletion request status.",
      );
    } finally {
      setCheckingDeletionRequest(false);
    }
  }

  async function submitDeletionRequest() {
    if (!client) {
      setDeletionError("Supabase is not configured.");
      return;
    }
    if (deletionConfirmation !== "DELETE") {
      setDeletionError('Type "DELETE" to confirm this request.');
      return;
    }
    setSubmittingDeletionRequest(true);
    setDeletionError("");
    try {
      const { data, error } = await client.rpc("request_account_deletion", {
        p_reason: deletionReason.trim(),
      });
      if (error) throw error;
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("The deletion request returned an invalid response.");
      }
      const result = data as {
        success?: unknown;
        message?: unknown;
        status?: unknown;
      };
      if (result.success !== true) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Could not submit deletion request.",
        );
      }
      const status =
        typeof result.status === "string" ? result.status : "pending";
      setDeletionRequest({
        status,
        requested_at: new Date().toISOString(),
        processed_at: null,
        admin_note: "",
      });
      setDeletionStep(1);
      setDeletionConfirmation("");
      toast.success(
        typeof result.message === "string"
          ? result.message
          : "Account deletion request submitted.",
      );
    } catch (error) {
      if (isAdministratorDeletionRestriction(error)) {
        setDeletionError(
          "Administrator accounts cannot request account deletion. Please transfer administrator ownership before trying again.",
        );
        return;
      }
      console.error(
        "[UserShell] Failed to submit account deletion request",
        error,
      );
      const message =
        error instanceof Error
          ? error.message
          : "Could not submit account deletion request.";
      setDeletionError(message);
      if (
        message
          .toLowerCase()
          .includes("already have an active account deletion request")
      ) {
        setDeletionRequest(
          (current) =>
            current ?? {
              status: "pending",
              requested_at: new Date().toISOString(),
              processed_at: null,
              admin_note: "",
            },
        );
        setDeletionStep(1);
      }
    } finally {
      setSubmittingDeletionRequest(false);
    }
  }

  const deletionRequestActive =
    deletionRequest?.status === "pending" ||
    deletionRequest?.status === "processing" ||
    deletionRequest?.status === "completed";

  return (
    <div
      className="isolate min-h-screen pb-24 lg:pb-0 lg:pl-64"
      style={{ background }}
    >
      <ApprovalNotificationModal />
      <Image
        src={image1}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed bottom-20 left-[30px] blur-[1px] opacity-20 -z-10 w-40 select-none"
      />
      {/* <Image
        src={image5}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed bottom-20 left-[0px] blur-[1px] opacity-20 -z-10 w-100 select-none"
      /> */}
      <Image
        src={image5}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed top-15 right-[40px] blur-[1px] opacity-20 -z-10 w-40 select-none"
      />
      <aside className="fixed left-0 top-0 hidden h-screen w-64 flex-col border-r border-[#1E4A7A]/40 bg-[#04142E]/95 px-5 py-6 lg:flex">
        <Link href="/dashboard" className="mb-8 flex items-center gap-3 px-2">
          <Image
            src={logoImage}
            alt=""
            aria-hidden="true"
            className="h-10 w-[60px] shrink-0 rounded-xl object-contain"
          />
          <div>
            <div className="text-xl font-black tracking-tight text-white">
              NnexoraPay
            </div>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
              Rewards Wallet
            </div>
          </div>
        </Link>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {nav.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${active ? "bg-[#14E5A5]/12 text-[#14E5A5]" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
              >
                <Icon size={19} strokeWidth={active ? 2.5 : 2} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl bg-[#132238] p-4 text-white">
          <Clock3 size={19} className="mb-3 text-[#ffd166]" />
          <p className="text-sm font-bold">Next reward</p>
          <p className="mt-1 text-xs text-slate-300">₦15,000 in 2 hours</p>
          <Link
            href="/tasks"
            className="mt-3 block text-xs font-black text-[#ffd166]"
          >
            VIEW TASKS →
          </Link>
        </div>
        <div className="mt-4 space-y-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setLogoutOpen(true)}
            className="w-full justify-start border-[#1E4A7A] bg-[#0B1E3F] text-slate-200 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} /> Log out
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void openDeletionRequest()}
            className="w-full justify-start"
          >
            <ShieldAlert size={16} /> Delete account
          </Button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-[#1E4A7A]/40 bg-[#04142E]/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <Sheet>
            <SheetTrigger asChild>
              <button
                aria-label="Open menu"
                className="grid h-10 w-10 place-items-center rounded-xl border border-[#1E4A7A] bg-[#0B1E3F] text-slate-200"
              >
                <Menu size={21} />
              </button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="w-[82%] max-w-sm flex-col gap-0 border-r border-[#1E4A7A]/50 bg-[#04142E]/95 px-5 py-6 text-white backdrop-blur-xl"
            >
              <SheetTitle className="mb-8 flex items-center gap-3 pr-10 text-left text-white">
                <Image
                  src={logoImage}
                  alt=""
                  aria-hidden="true"
                  className="h-10 w-[60px] shrink-0 rounded-xl object-contain"
                />
                <span>
                  <span className="block text-lg font-black tracking-tight">
                    NnexoraPay
                  </span>
                  <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">
                    Rewards Wallet
                  </span>
                </span>
              </SheetTitle>
              <p className="mb-3 px-3 text-[10px] font-black uppercase tracking-[0m] text-slate-600">
                my account
              </p>
              <nav
                aria-label="Mobile navigation"
                className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1"
              >
                {nav.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" &&
                      pathname.startsWith(`${item.href}/`));
                  const Icon = item.icon;
                  return (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${active ? "bg-[#14E5A5]/12 text-[#14E5A5] shadow-[inset_2px_0_0_#14E5A5]" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                      >
                        <Icon size={19} strokeWidth={active ? 2.5 : 2} />
                        {item.label}
                      </Link>
                    </SheetClose>
                  );
                })}
              </nav>
              <div className="mt-5 rounded-2xl border border-[#1E4A7A]/50 bg-[#132238] p-4 text-white">
                <Clock3 size={19} className="mb-3 text-[#ffd166]" />
                <p className="text-sm font-bold">Next reward</p>
                <p className="mt-1 text-xs text-slate-300">
                  ₦15,000 in 2 hours
                </p>
                <SheetClose asChild>
                  <Link
                    href="/tasks"
                    className="mt-3 block text-xs font-black text-[#ffd166]"
                  >
                    VIEW TASKS →
                  </Link>
                </SheetClose>
              </div>
              <div className="mt-4 space-y-2">
                <SheetClose asChild>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLogoutOpen(true)}
                    className="w-full justify-start border-[#1E4A7A] bg-[#0B1E3F] text-slate-200 hover:bg-white/10 hover:text-white"
                  >
                    <LogOut size={16} /> Log out
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => void openDeletionRequest()}
                    className="w-full justify-start"
                  >
                    <ShieldAlert size={16} /> Delete account
                  </Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
          <Link href="/dashboard" className="flex items-center gap-2">
            <Image
              src={logoImage}
              alt=""
              aria-hidden="true"
              className="h-9 w-[48px] shrink-0 rounded-xl object-contain"
            />
            <span className="font-black tracking-tight text-white">
              NnexoraPay
            </span>
          </Link>
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative grid h-10 w-10 place-items-center rounded-full border border-[#1E4A7A] bg-[#0B1E3F] text-slate-200"
          >
            <Bell size={19} />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-[#ea1831]" />
          </Link>
        </div>
      </header>

      <Dialog
        open={logoutOpen}
        onOpenChange={(open) => {
          if (!signingOut) setLogoutOpen(open);
        }}
      >
        <DialogContent className="border-[#1E4A7A] bg-[#04142E] text-white">
          <DialogHeader>
            <DialogTitle>Log out of NnexoraPay?</DialogTitle>
            <DialogDescription className="text-slate-400">
              You will need to sign in again to access your account.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLogoutOpen(false)}
              disabled={signingOut}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void logout()}
              disabled={signingOut}
              className="bg-[#14E5A5] font-black text-[#020B1A]"
            >
              {signingOut ? "Logging out…" : "Log out"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletionOpen}
        onOpenChange={(open) => {
          if (!submittingDeletionRequest) setDeletionOpen(open);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto border-red-400/30 bg-[#04142E] text-white">
          <DialogHeader>
            <DialogTitle className="text-red-200">Delete account</DialogTitle>
            <DialogDescription className="text-slate-300">
              Account deletion is permanent. Some financial and audit records
              may be retained where required. This submits a request for review;
              it does not immediately delete your account.
            </DialogDescription>
          </DialogHeader>
          {checkingDeletionRequest && (
            <p role="status" className="text-sm text-slate-400">
              Checking your request status…
            </p>
          )}
          {deletionRequest && (
            <div className="rounded-xl border border-[#1E4A7A]/60 bg-[#020B1A]/70 p-3 text-sm">
              <p className="font-bold capitalize text-white">
                Latest request: {deletionRequest.status.replaceAll("_", " ")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Submitted{" "}
                {new Date(deletionRequest.requested_at).toLocaleString()}
              </p>
              {deletionRequest.admin_note && (
                <p className="mt-2 text-xs text-slate-300">
                  Admin note: {deletionRequest.admin_note}
                </p>
              )}
            </div>
          )}
          {deletionError && (
            <p
              role="alert"
              className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"
            >
              {deletionError}
            </p>
          )}

          {deletionStep === 1 ? (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeletionOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setDeletionError("");
                  setDeletionStep(2);
                }}
                disabled={checkingDeletionRequest || deletionRequestActive}
              >
                {deletionRequestActive
                  ? "Request already submitted"
                  : "Continue"}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <Label htmlFor="deletion-reason">Reason (optional)</Label>
                <Textarea
                  id="deletion-reason"
                  value={deletionReason}
                  onChange={(event) => setDeletionReason(event.target.value)}
                  maxLength={2000}
                  className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white"
                />
              </div>
              <div>
                <Label htmlFor="deletion-confirmation">
                  Type DELETE to confirm
                </Label>
                <Input
                  id="deletion-confirmation"
                  value={deletionConfirmation}
                  onChange={(event) =>
                    setDeletionConfirmation(event.target.value)
                  }
                  autoComplete="off"
                  className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeletionStep(1)}
                  disabled={submittingDeletionRequest}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void submitDeletionRequest()}
                  disabled={
                    submittingDeletionRequest ||
                    deletionConfirmation !== "DELETE"
                  }
                >
                  {submittingDeletionRequest
                    ? "Submitting…"
                    : "Submit deletion request"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <main className="mx-auto max-w-6xl px-4 py-5 lg:px-8 lg:py-8">
        {children}
      </main>

      <nav
        aria-label="Bottom navigation"
        className="fixed bottom-0 left-0 z-40 w-full border-t border-[#1E4A7A]/60 bg-[#04142E]/95 px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-1 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-xl gap-1">
          {nav
            .filter((item) =>
              [
                "/dashboard",
                // "/tasks",
                "/community",
                "/support",
                "/referrals",
              ].includes(item.href),
            )
            .map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 min-w-0 flex-1 pt-2 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 ${active ? "text-[#14E5A5]" : "text-slate-400"}`}
                >
                  <Icon size={18} strokeWidth={active ? 2.7 : 2} />
                  <span className="max-w-full truncate text-[12px] font-bold">
                    {item.label}
                  </span>
                </Link>
              );
            })}
        </div>
      </nav>
    </div>
  );
}
