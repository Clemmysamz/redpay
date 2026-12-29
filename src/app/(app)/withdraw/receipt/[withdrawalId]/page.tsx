"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  Clock3,
  Headset,
  ShieldAlert,
} from "lucide-react";

type Receipt = {
  id: string;
  reference: string | null;
  requested_amount: number | string;
  fee: number | string;
  net_payout: number | string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  paid_at: string | null;
};

type BankAccount = {
  bank_name: string;
  account_name: string;
  account_number: string;
};

function formatNaira(value: number | string | null) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "Unavailable";
}

function formatDate(value: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString("en-NG", { timeZone: "Africa/Lagos" });
}

function statusDetails(status: string) {
  const normalized = status.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");

  if (normalized === "paid" || normalized === "successful" || normalized === "completed") {
    return {
      icon: CheckCircle2,
      title: "Withdrawal successful",
      description: "Your withdrawal has been paid successfully.",
      tone: "border-[#14E5A5]/30 bg-[#14E5A5]/10 text-[#14E5A5]",
      label: "Successful",
    };
  }
  if (normalized === "rejected" || normalized === "failed" || normalized === "cancelled") {
    return {
      icon: ShieldAlert,
      title: "Withdrawal not completed",
      description:
        normalized === "rejected"
          ? "Your request was rejected by an administrator. Any returned balance will be reflected in your wallet."
          : `This withdrawal was ${normalized.replaceAll("_", " ")}.`,
      tone: "border-red-400/30 bg-red-400/10 text-red-300",
      label: normalized.replaceAll("_", " "),
    };
  }
  if (normalized === "approved" || normalized === "processing") {
    return {
      icon: Banknote,
      title: normalized === "approved" ? "Withdrawal approved" : "Withdrawal processing",
      description:
        normalized === "approved"
          ? "Your withdrawal has been approved and is awaiting payout."
          : "Your payout is being processed. We'll update you when it is complete.",
      tone: "border-[#14E5A5]/30 bg-[#14E5A5]/10 text-[#14E5A5]",
      label: normalized.replaceAll("_", " "),
    };
  }

  if (normalized === "pending" || normalized === "under_review") {
    return {
      icon: Clock3,
      title: normalized === "pending" ? "Withdrawal pending" : "Withdrawal under review",
      description:
        normalized === "under_review"
          ? "Your request is under review by an administrator. You don't need to worry; we'll update you when the review is complete."
          : "Your request is pending and waiting for admin approval. Don't worry; we'll notify you as soon as it has been reviewed.",
      tone: "border-amber-400/30 bg-amber-400/10 text-amber-300",
      label: normalized.replaceAll("_", " "),
    };
  }

  return {
    icon: Clock3,
    title: "Withdrawal status update",
    description: `Your withdrawal currently has the status: ${normalized.replaceAll("_", " ") || "unknown"}. Please check back for updates.`,
    tone: "border-[#1E4A7A] bg-[#07172f] text-slate-300",
    label: normalized.replaceAll("_", " ") || "unknown",
  };
}

export default function WithdrawalReceiptPage() {
  const { withdrawalId } = useParams<{ withdrawalId: string }>();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [bankAccount, setBankAccount] = useState<BankAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadReceipt() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/me/withdrawals/${encodeURIComponent(withdrawalId)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const body = await response.json();
        if (!response.ok) {
          throw new Error(body.error ?? "Could not load this receipt");
        }
        setReceipt(body.withdrawal ?? null);
        setBankAccount(body.bankAccount ?? null);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        console.error("[Withdrawal receipt] Failed to load receipt", loadError);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load this receipt",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReceipt();
    return () => controller.abort();
  }, [withdrawalId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-8 text-center text-sm text-slate-300">
        Loading your withdrawal receipt...
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
        <p role="alert" className="text-sm font-bold text-red-200">
          {error || "This withdrawal receipt could not be found."}
        </p>
        <Link
          href="/withdraw"
          className="mt-5 inline-flex items-center gap-2 text-sm font-black text-[#14E5A5]"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to withdrawals
        </Link>
      </section>
    );
  }

  const status = statusDetails(receipt.status);
  const StatusIcon = status.icon;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <Link
        href="/withdraw"
        className="inline-flex items-center gap-2 text-sm font-bold text-slate-300 transition hover:text-white"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to withdrawals
      </Link>

      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="border-b border-[#1E4A7A]/50 p-5 sm:p-7">
          <div className={`flex items-start gap-4 rounded-xl border p-4 ${status.tone}`}>
            <StatusIcon size={24} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-black text-white">{status.title}</h1>
              <p className="mt-1 text-sm leading-6 text-slate-300">
                {status.description}
              </p>
            </div>
          </div>
          <div className="mt-6 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Net payout
              </p>
              <p className="mt-1 text-3xl font-black text-white">
                {formatNaira(receipt.net_payout ?? receipt.requested_amount)}
              </p>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-black capitalize ${status.tone}`}>
              {status.label}
            </span>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-7">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-slate-400">
              Transaction details
            </p>
            <dl className="mt-3 divide-y divide-[#1E4A7A]/40 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] px-4">
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-400">Reference</dt>
                <dd className="break-all text-right font-bold text-white">
                  {receipt.reference || receipt.id}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-400">Requested amount</dt>
                <dd className="font-bold text-white">
                  {formatNaira(receipt.requested_amount)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-400">Fee</dt>
                <dd className="font-bold text-white">{formatNaira(receipt.fee)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-400">Submitted</dt>
                <dd className="text-right font-bold text-white">
                  {formatDate(receipt.created_at)}
                </dd>
              </div>
              {receipt.paid_at && (
                <div className="flex justify-between gap-4 py-3 text-sm">
                  <dt className="text-slate-400">Paid</dt>
                  <dd className="text-right font-bold text-white">
                    {formatDate(receipt.paid_at)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {bankAccount && (
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Payout account
              </p>
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-4">
                <Building2 size={19} className="mt-0.5 text-[#14E5A5]" aria-hidden="true" />
                <div className="space-y-1 text-sm">
                  <p className="font-black text-white">{bankAccount.bank_name}</p>
                  <p className="text-slate-300">{bankAccount.account_name}</p>
                  <p className="font-mono text-slate-300">{bankAccount.account_number}</p>
                </div>
              </div>
            </div>
          )}

          {receipt.status.toLowerCase() === "rejected" && receipt.admin_note && (
            <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-4">
              <p className="text-xs font-black uppercase tracking-wider text-red-200">
                Admin note
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                {receipt.admin_note}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-[#14E5A5]/20 bg-[#14E5A5]/5 p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                <Headset size={19} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-white">
                  Need help with this withdrawal?
                </p>
                <p className="mt-1 text-sm leading-6 text-slate-400">
                  If you have an issue with this withdrawal, your funds were not
                  credited, or approval is taking too long, reach out to an admin
                  in the support chat.
                </p>
                <Link
                  href="/support#chatbot"
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#14E5A5]/30 bg-[#14E5A5]/10 px-3 py-2 text-xs font-black text-[#14E5A5] transition hover:bg-[#14E5A5]/15"
                >
                  <Headset size={15} aria-hidden="true" />
                  Contact admin
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
