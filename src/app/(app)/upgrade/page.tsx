"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock3,
  Copy,
  Crown,
  ShieldCheck,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Link from "next/link";
import PaymentWarningDialog from "@/components/PaymentWarningDialog";

type PaymentAccount = {
  account_name: string;
  bank_name: string;
  account_number: string;
  payment_purpose: string;
};
type Plan = {
  id: string;
  plan_code: string;
  plan_name: string;
  description: string;
  price_ngn: number;
  duration_days: number;
  benefits: string[];
  is_active: boolean;
  sort_order: number;
};
type Payment = {
  id: string;
  plan_id: string;
  amount_ngn: number;
  payment_reference: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  plan: { plan_name: string; plan_code: string } | null;
};
type CurrentMembership = {
  plan_id: string;
  plan_name: string;
  price_ngn: number;
  duration_days: number;
  amount_paid_ngn: number | null;
  starts_at: string | null;
  activated_at: string | null;
  expires_at: string | null;
  plan: Plan | null;
};

export default function UpgradePage() {
  const [selected, setSelected] = useState<Plan | null>(null);
  const [pendingPlan, setPendingPlan] = useState<Plan | null>(null);
  const [paymentWarningOpen, setPaymentWarningOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [currentMembership, setCurrentMembership] =
    useState<CurrentMembership | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [membershipError, setMembershipError] = useState("");
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsError, setPaymentsError] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const selectedPlan = selected;

  useEffect(() => {
    let cancelled = false;

    fetch("/api/catalog")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(
            body.detail ?? body.error ?? "Could not load membership plans",
          );
        if (!cancelled) setPlans(body.plans ?? []);
      })
      .catch((error: unknown) => {
        console.error("[Upgrade] Failed to load Supabase plan catalog", error);
        if (!cancelled)
          setCatalogError(
            error instanceof Error
              ? error.message
              : "Could not load membership plans",
          );
      })
      .finally(() => {
        if (!cancelled) setPlansLoading(false);
      });

    async function loadMembership() {
      try {
        const response = await fetch("/api/me/membership");
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load current membership");
        const plan = Array.isArray(body.membership?.plan)
          ? body.membership.plan[0]
          : body.membership?.plan;
        if (body.membership) {
          const currentPlan: Plan | null = plan
            ? {
                id: plan.id,
                plan_code: plan.plan_code,
                plan_name: plan.plan_name,
                description: plan.description ?? "",
                price_ngn: Number(plan.price_ngn ?? 0),
                duration_days: Number(plan.duration_days ?? 0),
                benefits: Array.isArray(plan.benefits) ? plan.benefits : [],
                is_active: false,
                sort_order: -1,
              }
            : null;
          if (!cancelled) {
            setCurrentMembership({
              plan_id: body.membership.plan_id,
              plan_name: plan?.plan_name ?? "Current membership",
              price_ngn: Number(plan?.price_ngn ?? 0),
              duration_days: Number(plan?.duration_days ?? 0),
              amount_paid_ngn:
                body.membership.amount_paid_ngn == null
                  ? null
                  : Number(body.membership.amount_paid_ngn),
              starts_at: body.membership.starts_at ?? null,
              activated_at: body.membership.activated_at ?? null,
              expires_at: body.membership.expires_at ?? null,
              plan: currentPlan,
            });
            setMembershipError("");
          }
        } else if (!cancelled) {
          setCurrentMembership(null);
          setMembershipError("");
        }
      } catch (error: unknown) {
        console.error(
          "[Upgrade] Failed to load Supabase membership status",
          error,
        );
        if (!cancelled)
          setMembershipError(
            error instanceof Error
              ? error.message
              : "Could not load current membership",
          );
      } finally {
        if (!cancelled) setMembershipLoading(false);
      }
    }

    async function loadPayments() {
      try {
        const response = await fetch("/api/me/payments");
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load payment status");
        if (!cancelled) {
          setPayments(body.payments ?? []);
          setPaymentsError("");
        }
      } catch (error: unknown) {
        console.error(
          "[Upgrade] Failed to load Supabase payment status",
          error,
        );
        if (!cancelled)
          setPaymentsError(
            error instanceof Error
              ? error.message
              : "Could not load payment status",
          );
      } finally {
        if (!cancelled) setPaymentsLoading(false);
      }
    }

    const refreshStatus = () => {
      void loadMembership();
      void loadPayments();
    };
    refreshStatus();
    window.addEventListener("focus", refreshStatus);
    const refreshInterval = window.setInterval(refreshStatus, 30000);

    async function loadAccounts() {
      try {
        const response = await fetch("/api/bank-accounts");
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load payment accounts");
        if (!cancelled) setAccounts(body.accounts ?? []);
      } catch (error) {
        if (!cancelled)
          toast.error(
            error instanceof Error
              ? error.message
              : "Could not load payment accounts",
          );
      }
    }
    void loadAccounts();

    return () => {
      cancelled = true;
      window.removeEventListener("focus", refreshStatus);
      window.clearInterval(refreshInterval);
    };
  }, []);

  const displayedPlans =
    currentMembership?.plan &&
    !plans.some((plan) => plan.id === currentMembership.plan_id)
      ? [currentMembership.plan, ...plans]
      : plans;

  function choosePlan(plan: Plan) {
    setReference("");
    setFile(null);
    setSubmitted(false);
    setPendingPlan(plan);
    setPaymentWarningOpen(true);
  }

  function continueToMembershipPayment() {
    if (!pendingPlan) return;
    setSelected(pendingPlan);
    setPendingPlan(null);
    setPaymentWarningOpen(false);
  }

  async function copyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success("Account number copied");
    } catch (error) {
      console.error("[Upgrade] Account number copy failed", error);
      toast.error("Clipboard access is unavailable");
    }
  }

  async function submitProof() {
    if (!selectedPlan || !file) {
      toast.error("Choose a plan and upload a payment screenshot.");
      return;
    }
    const form = new FormData();
    form.set("category", "membership-upgrade");
    form.set("amount", String(selectedPlan.price_ngn));
    form.set("catalogItemId", selectedPlan.id);
    form.set("catalogItemName", selectedPlan.plan_name);
    form.set("paymentReference", reference.trim());
    form.set("proof", file);
    setSubmitting(true);
    try {
      const response = await fetch("/api/payments/create", {
        method: "POST",
        body: form,
      });
      const body = await response.json();
      if (!response.ok) {
        toast.error(
          body.detail ?? body.error ?? "Could not submit payment proof",
        );
        return;
      }
      if (body.submission) {
        const payment: Payment = {
          id: body.submission.id,
          plan_id: body.submission.plan_id,
          amount_ngn: Number(body.submission.amount_ngn),
          payment_reference: body.submission.payment_reference,
          status: body.submission.status,
          admin_note: "",
          created_at: body.submission.created_at,
          plan: {
            plan_name: selectedPlan.plan_name,
            plan_code: selectedPlan.plan_code,
          },
        };
        setPayments((current) => [
          payment,
          ...current.filter((item) => item.id !== payment.id),
        ]);
        setPaymentsError("");
        setPaymentsLoading(false);
      }
      setSubmitted(true);
      setSelected(null);
      toast.success("Payment proof submitted for admin review");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not submit payment proof",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PaymentWarningDialog
        open={paymentWarningOpen}
        onOpenChange={(open) => {
          setPaymentWarningOpen(open);
          if (!open) setPendingPlan(null);
        }}
        onContinue={continueToMembershipPayment}
      />
      <section className="relative overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] via-[#0B1E3F] to-[#07172f] p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-[#14E5A5]/[0.08] blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#14E5A5]/20 bg-[#14E5A5]/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#14E5A5]">
              <Crown size={13} />
              Membership
            </p>
            <h1 className="mt-3 text-2xl font-black text-white sm:text-3xl">
              Choose your plan
            </h1>
            <p className="mt-1.5 text-sm leading-5 text-slate-300">
              Pick a membership, transfer the listed amount, and submit proof
              for verification.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 sm:max-w-48">
            <ShieldCheck size={18} className="shrink-0 text-[#14E5A5]" />
            <span>Membership activates after payment review.</span>
          </div>
        </div>
      </section>

      {submitted && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-4 py-3 text-sm font-bold text-[#5df0c0]"
        >
          <Check size={17} />
          Payment proof submitted for verification.
        </div>
      )}

      {(catalogError || membershipError || paymentsError) && (
        <div className="space-y-2">
          {catalogError && (
            <p
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200"
            >
              {catalogError}
            </p>
          )}
          {membershipError && (
            <p
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200"
            >
              Could not verify your active membership. Refresh this page before
              choosing a plan.
            </p>
          )}
          {paymentsError && (
            <p
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200"
            >
              Could not verify submitted membership payments. Refresh this page
              before choosing a plan.
            </p>
          )}
        </div>
      )}

      {currentMembership && (
        <section className="rounded-2xl border border-[#14E5A5]/25 bg-[#14E5A5]/[0.07] p-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
              <Crown size={19} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#14E5A5]">
                Current membership
              </p>
              <h2 className="truncate text-lg font-black text-white">
                {currentMembership.plan_name}
              </h2>
            </div>
            <Badge className="ml-auto shrink-0 border border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]">
              Active
            </Badge>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#14E5A5]/15 pt-3 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Duration
              </p>
              <p className="mt-1 text-sm font-bold text-white">
                {currentMembership.duration_days} days
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Amount paid
              </p>
              <p className="mt-1 text-sm font-bold text-white">
                {currentMembership.amount_paid_ngn === null
                  ? "Unavailable"
                  : `₦${currentMembership.amount_paid_ngn.toLocaleString("en-NG")}`}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Expires
              </p>
              <p className="mt-1 text-sm font-bold text-white">
                {currentMembership.expires_at
                  ? new Date(currentMembership.expires_at).toLocaleDateString(
                      "en-NG",
                    )
                  : "Not set"}
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-white sm:text-xl">
              Available plans
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Compare benefits, price, and duration.
            </p>
          </div>
          <Link
            className="shrink-0 text-xs font-bold text-[#14E5A5] underline underline-offset-4 hover:text-[#5df0c0]"
            href="/support"
          >
            Need help?
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {displayedPlans.map((plan) => {
            const isPopular = plan.plan_name === "Gold";
            const isActivePlan = plan.id === currentMembership?.plan_id;
            const planPayments = payments.filter(
              (payment) => payment.plan_id === plan.id,
            );
            const hasPendingPayment = planPayments.some((payment) =>
              ["pending", "under_review", "under-review"].includes(
                payment.status.toLowerCase(),
              ),
            );
            const isRejected =
              !hasPendingPayment &&
              planPayments[0]?.status.toLowerCase() === "rejected";
            const badgeLabel = isActivePlan
              ? "Active"
              : hasPendingPayment
                ? "Under review"
                : isRejected
                  ? "Rejected"
                  : isPopular
                    ? "Popular"
                    : null;
            const badgeTone = isActivePlan
              ? "border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]"
              : hasPendingPayment
                ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
                : isRejected
                  ? "border-red-400/20 bg-red-400/10 text-red-300"
                  : "border-[#FBBF24]/20 bg-[#F59E0B]/10 text-[#FBBF24]";
            const benefits = Array.isArray(plan.benefits) ? plan.benefits : [];

            return (
              <Card
                key={plan.id}
                className={`h-full rounded-2xl border bg-[#0B1E3F]/90 p-4 shadow-sm transition sm:p-5 ${
                  isActivePlan
                    ? "border-[#14E5A5]/50"
                    : isPopular
                      ? "border-[#FBBF24]/45 hover:-translate-y-0.5"
                      : "border-[#1E4A7A]/70 hover:-translate-y-0.5"
                }`}
              >
                <CardContent className="flex h-full flex-col p-0">
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`grid size-10 place-items-center rounded-xl ${
                        isPopular
                          ? "bg-[#F59E0B]/10 text-[#FBBF24]"
                          : "bg-[#2563EB]/15 text-[#60A5FA]"
                      }`}
                    >
                      <Crown size={19} />
                    </div>
                    {isActivePlan && badgeLabel === "Active" && (
                      <Badge className={`border ${badgeTone}`}>
                        {badgeLabel}
                      </Badge>
                    )}
                  </div>

                  <h3 className="mt-3 text-lg font-black text-white">
                    {plan.plan_name}
                  </h3>
                  <p className="mt-1 text-2xl font-black text-white">
                    {plan.price_ngn > 0
                      ? `₦${Number(plan.price_ngn).toLocaleString("en-NG")}`
                      : "Price not configured"}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-400">
                    <Clock3 size={13} />
                    {plan.duration_days} days
                  </p>
                  {plan.description ? (
                    <p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-slate-400">
                      {plan.description}
                    </p>
                  ) : (
                    <p className="mt-3 min-h-10 text-sm text-slate-500">
                      Membership access
                    </p>
                  )}

                  <div className="my-4 border-t border-[#1E4A7A]/60" />
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Plan benefits
                  </p>
                  {benefits.length ? (
                    <ul className="mt-2 flex-1 space-y-2">
                      {benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-2 text-sm text-slate-300"
                        >
                          <Check
                            size={15}
                            className="mt-0.5 shrink-0 text-[#14E5A5]"
                          />
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 flex-1 text-sm text-slate-500">
                      Benefits will be listed soon.
                    </p>
                  )}
                  <Button
                    disabled={
                      isActivePlan ||
                      hasPendingPayment ||
                      membershipLoading ||
                      paymentsLoading ||
                      Boolean(membershipError) ||
                      Boolean(paymentsError) ||
                      plan.price_ngn <= 0
                    }
                    onClick={() => choosePlan(plan)}
                    className={`mt-5 h-10 w-full font-black disabled:opacity-50 ${
                      isActivePlan || hasPendingPayment
                        ? "bg-[#1E4A7A] text-white hover:bg-[#1E4A7A]"
                        : "bg-[#14E5A5] text-[#020B1A] hover:bg-[#2ff0b6]"
                    }`}
                  >
                    {isActivePlan
                      ? "Active plan"
                      : hasPendingPayment
                        ? "Submitted"
                        : membershipLoading || paymentsLoading
                          ? "Checking membership…"
                          : membershipError || paymentsError
                            ? "Status unavailable"
                            : plan.price_ngn > 0
                              ? `Choose ${plan.plan_name}`
                              : "Contact support to configure price"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
          {plansLoading && (
            <p className="col-span-full rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-6 text-center text-sm text-slate-400">
              Loading membership plans…
            </p>
          )}
          {!plansLoading && !displayedPlans.length && !catalogError && (
            <p className="col-span-full rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-6 text-center text-sm text-slate-400">
              No membership plans are available right now.
            </p>
          )}
          {!plansLoading && !displayedPlans.length && catalogError && (
            <p className="col-span-full rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-6 text-center text-sm text-slate-400">
              Membership plans are unavailable. Please try again later.
            </p>
          )}
        </div>
      </section>

      {payments.length > 0 && (
        <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-black text-white">Payment activity</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Track your submitted proof and review status.
              </p>
            </div>
            <Badge className="border border-[#1E4A7A] bg-[#07172f] text-slate-300">
              {payments.length}
            </Badge>
          </div>
          <div className="mt-3 divide-y divide-[#1E4A7A]/50">
            {payments.map((payment) => {
              const normalizedStatus = payment.status
                .toLowerCase()
                .replaceAll("-", "_");
              const statusTone = ["approved", "paid"].includes(normalizedStatus)
                ? "border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]"
                : normalizedStatus === "rejected"
                  ? "border-red-400/20 bg-red-400/10 text-red-300"
                  : ["pending", "under_review"].includes(normalizedStatus)
                    ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
                    : "border-[#1E4A7A] bg-[#07172f] text-slate-300";

              return (
                <article
                  key={payment.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {payment.plan?.plan_name ?? "Membership payment"}
                    </p>
                    <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-slate-400">
                      {payment.payment_reference?.startsWith("NOT_PROVIDED_")
                        ? "No reference provided"
                        : payment.payment_reference ||
                          "No reference provided"}{" "}
                      ·{" "}
                      {new Date(payment.created_at).toLocaleDateString("en-NG")}
                    </p>
                    {payment.admin_note && (
                      <p className="mt-1 text-xs text-amber-300">
                        {payment.admin_note}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-black text-white">
                      ₦{Number(payment.amount_ngn).toLocaleString("en-NG")}
                    </p>
                    <Badge className={`mt-1 border capitalize ${statusTone}`}>
                      {payment.status.replaceAll("_", " ").replaceAll("-", " ")}
                    </Badge>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-500">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" />
        Membership is separate from wallet earnings. Buying a plan does not
        guarantee a payout or release existing balances.
      </p>

      <Dialog
        open={Boolean(selectedPlan)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-h-[95vh] overflow-y-auto rounded-3xl border border-[#1E4A7A] bg-[#0B1E3F] p-0 text-white sm:max-w-xl">
          {selectedPlan && (
            <>
              <div className="border-b border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 pr-14 sm:p-6">
                <DialogHeader>
                  <DialogTitle className="text-xl font-black text-white">
                    Complete your upgrade
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-[14px] text-slate-400">
                    Transfer the exact amount, then submit your payment proof.
                  </DialogDescription>
                </DialogHeader>
                <button
                  onClick={() => setSelected(null)}
                  aria-label="Close upgrade dialog"
                  className="absolute right-4 top-4 grid size-9 place-items-center rounded-xl border border-[#1E4A7A] text-slate-300 transition hover:bg-white/5 hover:text-white"
                >
                  <X size={18} />
                </button>
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#07172f]/70 p-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Selected plan
                    </p>
                    <p className="truncate text-sm font-black text-white">
                      {selectedPlan.plan_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {selectedPlan.duration_days} days
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Amount due
                    </p>
                    <p className="text-lg font-black text-[#14E5A5]">
                      ₦{Number(selectedPlan.price_ngn).toLocaleString("en-NG")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="w-full justify-center flex">
                <DialogHeader className="w-80 border-1 rounded-2xl p-2">
                  <div
                    aria-hidden="true"
                    className="mb-1 grid size-10 place-items-center rounded-full bg-red-500/15 text-red-400"
                  >
                    <TriangleAlert size={20} />
                  </div>
                  <DialogTitle className="text-lg font-black">
                    Payment warning
                  </DialogTitle>
                  <DialogDescription className="text-slate-300">
                    Do not use OPay to send payments to NnexoraPay. We recommend
                    using a commercial bank account instead. This warning
                    applies to payments you send, not the bank account you
                    choose to receive a withdrawal.
                  </DialogDescription>
                </DialogHeader>
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h3 className="text-[15px] font-600 text-white/80">
                    Transfer to an official account
                  </h3>
                  {accounts.length ? (
                    <div className="mt-3 space-y-2">
                      {accounts.map((account) => (
                        <div
                          key={account.account_number}
                          className="rounded-xl border flex flex-col gap-1.5 border-[#1E4A7A]/60 bg-[#07172f] p-3 text-sm"
                        >
                          <span className="flex justify-between">
                            <p className="text-[14px] text-white/70">Bank</p>
                            <p className="font-700 text-[17px] text-white">
                              {account.bank_name}
                            </p>
                          </span>
                          <span className="flex justify-between">
                            <p className="text-[14px] text-white/70">
                              Account Name
                            </p>
                            <p className="font-700 text-[17px] text-white">
                              {account.account_name}
                            </p>
                          </span>
                          <span className="flex items-center justify-between gap-2">
                            <p className="text-[14px] text-white/70">
                              Account Number
                            </p>
                            <span className="flex items-center gap-2">
                              <p className="font-black text-[18px] text-white">
                                {account.account_number}
                              </p>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void copyAccountNumber(account.account_number)
                                }
                                className="h-7 gap-1 px-2 text-xs"
                              >
                                <Copy size={13} />
                                Copy
                              </Button>
                            </span>
                          </span>
                          {/* <p className="mt-1 text-[18px] text-slate-300">
                            {account.account_name}
                            <span className="mx-1 text-slate-500">·</span>
                            <span className="font-mono">
                              {account.account_number}
                            </span>
                          </p> */}
                          {/* <p className="mt-1 text-[18px] text-slate-500">
                            {account.payment_purpose}
                          </p> */}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-200">
                      Official membership payment accounts have not been
                      configured yet.
                    </p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {/* <div>
                    <Label
                      htmlFor="upgrade-payment-reference"
                      className="text-[14px] font-bold text-slate-300"
                    >
                      Payment reference (optional)
                    </Label>
                    <Input
                      id="upgrade-payment-reference"
                      className="mt-2 border-[#1E4A7A] bg-[#07172f] text-white"
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                      placeholder="Bank transfer reference"
                    />
                  </div> */}
                  <div>
                    <Label
                      htmlFor="upgrade-payment-proof"
                      className="text-[14px] font-bold text-slate-300"
                    >
                      Payment screenshot
                    </Label>
                    <label
                      htmlFor="upgrade-payment-proof"
                      className="mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#1E4A7A] bg-[#07172f] px-3 py-2 text-center text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/50"
                    >
                      <Upload size={17} className="shrink-0 text-[#14E5A5]" />
                      <span className="max-w-[180px] truncate">
                        {file?.name ?? "Choose image or PDF"}
                      </span>
                      <input
                        id="upgrade-payment-proof"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="sr-only"
                        onChange={(event) =>
                          setFile(event.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                  </div>
                </div>
                <Button
                  onClick={submitProof}
                  disabled={submitting}
                  className="h-11 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6] disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : "I have made this payment"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
