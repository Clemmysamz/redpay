"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  Building2,
  Check,
  Clock3,
  Copy,
  KeyRound,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import PaymentWarningDialog from "@/components/PaymentWarningDialog";

type FeeAccount = {
  account_name: string;
  bank_name: string;
  account_number: string;
  payment_purpose: string;
};
type Withdrawal = {
  id: string;
  reference: string | null;
  requested_amount: number | string;
  fee: number | string;
  net_payout: number | string | null;
  status: string;
  created_at: string;
};
type WithdrawalRequest = { id: string; reference?: string | null };

const withdrawalBanks = [
  "9PSB (9 Payment Service Bank)",
  "Access Bank",
  "Access Bank (Diamond legacy accounts)",
  "Accion Microfinance Bank",
  "ALAT by Wema",
  "Alpha Morgan Bank",
  "Carbon Microfinance Bank",
  "Citibank Nigeria",
  "Coronation Merchant Bank",
  "Ecobank Nigeria",
  "Eyowo",
  "FairMoney Microfinance Bank",
  "FBNQuest Merchant Bank",
  "Fidelity Bank",
  "FinaTrust Microfinance Bank",
  "First Bank of Nigeria",
  "First City Monument Bank (FCMB)",
  "FSDH Merchant Bank",
  "Globus Bank",
  "Greenwich Merchant Bank",
  "Guaranty Trust Bank (GTBank)",
  "Hope PSB",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda Microfinance Bank",
  "LAPO Microfinance Bank",
  "Lotus Bank",
  "Mint Finex MFB",
  "Moniepoint Microfinance Bank",
  "MTN MoMo",
  "Nova Commercial Bank",
  "OPay",
  "Optimus Bank",
  "Paga",
  "PalmPay",
  "Parallex Bank",
  "Parthian Bank",
  "Polaris Bank",
  "PremiumTrust Bank",
  "PremiumTrust Bank (business banking)",
  "Providus Bank",
  "Rand Merchant Bank",
  "Rubies Microfinance Bank",
  "Signature Bank",
  "SmartCash PSB (Airtel)",
  "Sparkle Microfinance Bank",
  "Stanbic IBTC Bank",
  "Standard Chartered Bank",
  "Sterling Bank",
  "SunTrust Bank",
  "TAJBank",
  "Tatum Bank",
  "The Alternative Bank (AltBank)",
  "Titan Trust Bank",
  "Union Bank",
  "United Bank for Africa (UBA)",
  "Unity Bank",
  "VFD Microfinance Bank (VBank)",
  "Wema Bank",
  "Zenith Bank",
] as const;

export default function WithdrawPage() {
  const [step, setStep] = useState(1);
  const [stepTransition, setStepTransition] = useState<{
    active: boolean;
    message: string;
    description: string;
  }>({ active: false, message: "", description: "" });
  const stepTransitionTimer = useRef<number | null>(null);
  const [paymentWarningOpen, setPaymentWarningOpen] = useState(false);
  const [key, setKey] = useState("");
  const [keyStatus, setKeyStatus] = useState("");
  const [keyValid, setKeyValid] = useState(false);
  const [premium, setPremium] = useState(false);
  const [membershipName, setMembershipName] = useState("");
  const [membershipError, setMembershipError] = useState("");
  const [feePercent, setFeePercent] = useState<number | null>(null);
  const [minimumWithdrawal, setMinimumWithdrawal] = useState<number | null>(
    null,
  );
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [feeAccounts, setFeeAccounts] = useState<FeeAccount[]>([]);
  const [feeAccountsLoading, setFeeAccountsLoading] = useState(true);
  const [feeAccountsError, setFeeAccountsError] = useState("");
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [feeFile, setFeeFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingKey, setCheckingKey] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [pendingProofRequest, setPendingProofRequest] =
    useState<WithdrawalRequest | null>(null);
  const [proofUploadError, setProofUploadError] = useState("");
  const [creationUnknown, setCreationUnknown] = useState(false);
  const [requestToken, setRequestToken] = useState<string | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const numericAmount = Number(amount) || 0;
  const fee =
    feePercent === null
      ? null
      : Math.round(
          ((numericAmount * feePercent) / 100 + Number.EPSILON) * 100,
        ) / 100;

  useEffect(() => {
    return () => {
      if (stepTransitionTimer.current !== null) {
        window.clearTimeout(stepTransitionTimer.current);
      }
    };
  }, []);

  function transitionToStep(
    nextStep: number,
    message: string,
    description: string,
  ) {
    if (stepTransitionTimer.current !== null) {
      window.clearTimeout(stepTransitionTimer.current);
    }

    setStepTransition({ active: true, message, description });
    stepTransitionTimer.current = window.setTimeout(() => {
      setStep(nextStep);
      setStepTransition({ active: false, message: "", description: "" });
      stepTransitionTimer.current = null;
    }, 4500);
  }

  function completeSubmission() {
    if (stepTransitionTimer.current !== null) {
      window.clearTimeout(stepTransitionTimer.current);
    }

    setStepTransition({
      active: true,
      message: "Confirming your withdrawal submission…",
      description:
        "Please wait while we confirm your payment proof and submit the withdrawal…",
    });
    stepTransitionTimer.current = window.setTimeout(() => {
      setSubmitted(true);
      setStepTransition({ active: false, message: "", description: "" });
      stepTransitionTimer.current = null;
    }, 3000);
  }

  useEffect(() => {
    const controller = new AbortController();
    const requestOptions = {
      cache: "no-store" as const,
      signal: controller.signal,
    };

    fetch("/api/me/membership", requestOptions)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load membership");
        const plan = body.membership?.plan;
        const name = String(
          Array.isArray(plan) ? plan[0]?.plan_name : (plan?.plan_name ?? ""),
        );
        setMembershipName(name);
        setPremium(
          Boolean(body.membership) &&
            name.toLowerCase() !== "starter" &&
            name.toLowerCase() !== "basic",
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("[Withdraw] Failed to load Supabase membership", error);
        setMembershipError(
          error instanceof Error
            ? error.message
            : "Could not load membership status",
        );
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not load membership status",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setMembershipLoading(false);
      });

    fetch("/api/catalog", requestOptions)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load withdrawal settings");
        if (body.errors?.settings) throw new Error(body.errors.settings);
        const settings = body.settings ?? {};
        const loadedFeePercent = Number(settings.withdrawalFeePercent);
        const loadedMinimumWithdrawal = Number(settings.minimumWithdrawal);
        if (
          !Number.isFinite(loadedFeePercent) ||
          loadedFeePercent < 0 ||
          loadedFeePercent > 100 ||
          !Number.isFinite(loadedMinimumWithdrawal) ||
          loadedMinimumWithdrawal <= 0
        ) {
          throw new Error(
            "Valid withdrawal fee and minimum amount are not configured.",
          );
        }
        setFeePercent(loadedFeePercent);
        setMinimumWithdrawal(loadedMinimumWithdrawal);
        setSettingsError("");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("[Withdraw] Failed to load Supabase settings", error);
        setSettingsError(
          error instanceof Error
            ? error.message
            : "Could not load withdrawal settings",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettingsLoading(false);
      });

    fetch("/api/bank-accounts", requestOptions)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load fee accounts");
        return body;
      })
      .then((body) => {
        setFeeAccounts(
          (body.accounts ?? []).filter((account: FeeAccount) =>
            account.payment_purpose?.toLowerCase().includes("withdrawal"),
          ),
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(
          "[Withdraw] Failed to load Supabase bank accounts",
          error,
        );
        setFeeAccountsError(
          error instanceof Error
            ? error.message
            : "Could not load fee accounts",
        );
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not load fee accounts",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setFeeAccountsLoading(false);
      });

    fetch("/api/me/withdrawals", requestOptions)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load withdrawal history");
        setWithdrawals(body.withdrawals ?? []);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(
          "[Withdraw] Failed to load Supabase withdrawal history",
          error,
        );
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Could not load withdrawal history",
        );
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not load withdrawal history",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });

    return () => controller.abort();
  }, []);

  async function copyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success("Account number copied");
    } catch (error) {
      console.error("[Withdraw] Account number copy failed", error);
      toast.error("Clipboard access is unavailable");
    }
  }

  async function validateKey() {
    setKeyStatus("");
    setCheckingKey(true);
    setKeyValid(false);
    try {
      const response = await fetch("/api/withdrawals/validate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: key }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to verify key.");
      setKeyStatus(body.message ?? "Key verification completed.");
      setKeyValid(Boolean(body.valid));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to verify key.";
      setKeyStatus(message);
      toast.error(message);
    } finally {
      setCheckingKey(false);
    }
  }

  async function uploadFeeProof(withdrawalId: string, file: File) {
    const form = new FormData();
    form.set("withdrawalId", withdrawalId);
    form.set("proof", file);
    const response = await fetch("/api/withdrawals/fee-proof", {
      method: "POST",
      body: form,
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.error ?? "Fee proof could not be uploaded");
  }

  async function refreshHistory() {
    const response = await fetch("/api/me/withdrawals", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.error ?? "Could not refresh withdrawal history");
    setWithdrawals(body.withdrawals ?? []);
    setHistoryError("");
  }

  async function submitWithdrawal() {
    if (settingsLoading || settingsError || minimumWithdrawal === null) {
      toast.error(settingsError || "Withdrawal settings are still loading.");
      return;
    }
    if (pendingProofRequest || creationUnknown) {
      toast.error(
        pendingProofRequest
          ? "Upload the fee receipt for your existing request before creating another."
          : "Your request may already have been created. Contact support before trying again.",
      );
      return;
    }
    if (!keyValid) {
      toast.error("A valid key is required.");
      return;
    }
    if (!premium) {
      toast.error("Premium membership approval is required.");
      return;
    }
    if (
      !bankName ||
      !accountName ||
      !/^\d{10}$/.test(accountNumber) ||
      numericAmount < minimumWithdrawal ||
      !feeFile
    ) {
      toast.error("Complete valid bank and withdrawal details.");
      return;
    }
    setSubmitting(true);
    try {
      const currentRequestToken = requestToken ?? crypto.randomUUID();
      setRequestToken(currentRequestToken);
      const response = await fetch("/api/withdrawals/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: key,
          amount: numericAmount,
          bankName,
          accountName,
          accountNumber,
          requestToken: currentRequestToken,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setRequestToken(null);
        throw new Error(body.error ?? "Withdrawal could not be submitted.");
      }
      if (typeof body.withdrawal?.id !== "string") {
        setCreationUnknown(true);
        throw new Error(
          "The withdrawal was created but no request ID was returned. Do not resubmit; contact support.",
        );
      }
      setRequestToken(null);

      const createdRequest: WithdrawalRequest = {
        id: body.withdrawal.id,
        reference:
          typeof body.withdrawal.payout_reference === "string"
            ? body.withdrawal.payout_reference
            : typeof body.withdrawal.reference === "string"
              ? body.withdrawal.reference
              : null,
      };
      setPendingProofRequest(createdRequest);
      setProofUploadError("");

      try {
        await uploadFeeProof(createdRequest.id, feeFile);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Fee proof could not be uploaded";
        setProofUploadError(message);
        toast.error(
          `Request ${createdRequest.reference ?? createdRequest.id} was created, but its fee proof failed. Retry the upload below; do not submit another request.`,
        );
        return;
      }

      setPendingProofRequest(null);
      completeSubmission();
      toast.success("Withdrawal request and fee proof submitted.");
      try {
        await refreshHistory();
      } catch (error) {
        console.error(
          "[Withdraw] Failed to refresh Supabase withdrawal history",
          error,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Withdrawal could not be submitted.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function retryFeeProof() {
    if (!pendingProofRequest || !feeFile || uploadingProof) return;
    setUploadingProof(true);
    setProofUploadError("");
    try {
      await uploadFeeProof(pendingProofRequest.id, feeFile);
      setPendingProofRequest(null);
      completeSubmission();
      toast.success(
        "Fee proof uploaded. Your withdrawal request is under review.",
      );
      try {
        await refreshHistory();
      } catch (error) {
        console.error(
          "[Withdraw] Failed to refresh Supabase withdrawal history",
          error,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Fee proof could not be uploaded";
      setProofUploadError(message);
      toast.error(message);
    } finally {
      setUploadingProof(false);
    }
  }

  return (
    <div className="space-y-5">
      {stepTransition.active && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] grid min-h-dvh place-items-center bg-[#020B1A]/95 px-6 backdrop-blur-md"
        >
          <div className="flex max-w-sm flex-col items-center text-center">
            <span className="grid size-16 place-items-center rounded-full border border-[#14E5A5]/30 bg-[#14E5A5]/10 text-[#14E5A5]">
              <LoaderCircle size={32} className="animate-spin" aria-hidden="true" />
            </span>
            <p className="mt-5 text-lg font-black text-white">
              {stepTransition.message}
            </p>
            <p className="mt-2 text-sm text-slate-400">
              {stepTransition.description}
            </p>
          </div>
        </div>
      )}
      <PaymentWarningDialog
        open={paymentWarningOpen}
        onOpenChange={setPaymentWarningOpen}
        onContinue={() => {
          setPaymentWarningOpen(false);
          transitionToStep(
            5,
            "Preparing withdrawal details…",
            "Please wait while we confirm your account details and payment setup…",
          );
        }}
      />
      <section className="relative overflow-hidden rounded-3xl  bg-gradient-to-br from-[#102954] via-[#0B1E3F] to-[#07172f] p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-[#14E5A5]/[0.08] blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#14E5A5]/20 bg-[#14E5A5]/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#14E5A5]">
              <Banknote size={13} />
              Withdraw
            </p>
            <h1 className="mt-3 text-2xl font-black text-white sm:text-3xl">
              Withdraw earnings
            </h1>
            {/* <p className="mt-1.5 text-sm leading-5 text-slate-300">
              Complete four quick steps to submit your withdrawal for review.
            </p> */}
          </div>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-300 sm:max-w-48">
            <Clock3 size={17} className="shrink-0 text-[#14E5A5]" />
            <span>Eligible requests usually take 1–2 business days.</span>
          </div>
        </div>
      </section>

      {settingsError && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-semibold text-red-200"
        >
          Withdrawal settings could not be loaded: {settingsError} The request
          form is disabled until valid settings are available.
        </p>
      )}

      {creationUnknown && !pendingProofRequest && !submitted && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-semibold text-red-200"
        >
          The server did not return a withdrawal request ID. To avoid a
          duplicate charge or request, this form is locked. Please contact
          support with your account details.
        </p>
      )}

       {submitted ? (
        <section className="mx-auto w-full max-w-3xl rounded-3xl border border-[#14E5A5]/25 bg-[#0B1E3F]/90 p-5 text-center sm:p-7">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-[#14E5A5]/10 text-[#14E5A5]">
            <Check size={24} />
          </div>
          <h2 className="mt-3 text-xl font-black text-white">Under review</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-5 text-slate-400">
            Your withdrawal request and fee proof have been submitted. Eligible
            payments are normally processed within 1–2 business days.
          </p>
          <Button
            onClick={() => {
              setSubmitted(false);
              setStep(1);
              setKeyValid(false);
              setKey("");
              setFeeFile(null);
              setAmount("");
              setBankName("");
              setAccountName("");
              setAccountNumber("");
              setRequestToken(null);
              setCreationUnknown(false);
              setProofUploadError("");
            }}
            className="mt-4 h-10 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
          >
            New withdrawal
          </Button>
        </section>
      ) : (
        <section className="mx-auto w-full max-w-3xl space-y-3">
          {/* <div
            className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-3 sm:p-4"
            aria-label={`Step ${step} of 5`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-black uppercase tracking-wider text-white">
                Step {step} of 5
              </p>
              <p className="text-xs font-bold text-[#14E5A5]">
                {stepLabels[step - 1]}
              </p>
            </div>
            <div
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={5}
              aria-valuenow={step}
              aria-label={`Step ${step} of 5`}
              className="mt-3 grid grid-cols-5 gap-1.5"
            >
              {[1, 2, 3, 4, 5].map((item) => (
                <span
                  key={item}
                  className={`h-1.5 rounded-full ${
                    item <= step ? "bg-[#14E5A5]" : "bg-[#1E4A7A]/70"
                  }`}
                />
              ))}
            </div>
            <ol className="mt-2 grid grid-cols-5 gap-1">
              {stepLabels.map((label, index) => (
                <li
                  key={label}
                  aria-current={index + 1 === step ? "step" : undefined}
                  className={`text-center text-[9px] font-bold sm:text-[10px] ${
                    index + 1 === step
                      ? "text-white"
                      : index + 1 < step
                        ? "text-[#14E5A5]"
                        : "text-slate-500"
                  }`}
                >
                  {String(index + 1).padStart(2, "0")} · {label}
                </li>
              ))}
            </ol>
          </div> */}

          {step === 1 && (
            <section className="mt-2 rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <KeyRound size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Verify access
                  </p>
                  <h2 className="mt-1 font-black text-white">
                    Enter your Nnexora key
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    Your 16-character key is unique to your account.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <Label
                    htmlFor="withdrawal-key"
                    className="text-xs font-bold text-slate-300"
                  >
                    Withdrawal key
                  </Label>
                  <Input
                    id="withdrawal-key"
                    value={key}
                    onChange={(event) => {
                      setKey(
                        event.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, "")
                          .slice(0, 16),
                      );
                      setKeyValid(false);
                      setKeyStatus("");
                    }}
                    className="mt-6 h-12 rounded-[16px] border-[#1E4A7A] bg-[#07172f] uppercase text-white placeholder:text-slate-500"
                    placeholder="16 character key"
                    autoComplete="off"
                  />
                </div>

                {!keyValid ? (
                  <Button
                    disabled={checkingKey || key.length !== 16}
                    onClick={validateKey}
                    className="mt-2 h-12 rounded-[20px] border border-[#1E4A7A] bg-[#102954] font-bold text-white hover:bg-[#173867] disabled:bg-[#07172f] disabled:text-slate-500"
                  >
                    {checkingKey ? "Verifying…" : "Verify key"}
                  </Button>
                ) : (
                  <Button
                    disabled={!keyValid}
                    onClick={() =>
                      transitionToStep(
                        2,
                        "Verifying withdrawal key…",
                        "Please wait while we verify your key and account access…",
                      )
                    }
                    className="h-12 rounded-[20px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                  >
                    Continue
                  </Button>
                )}
              </div>

              {keyStatus && (
                <p
                  role={keyValid ? "status" : "alert"}
                  className={`mt-3 rounded-xl border p-3 text-sm font-semibold ${
                    keyValid
                      ? "border-[#14E5A5]/20 bg-[#14E5A5]/[0.07] text-[#8df5d5]"
                      : "border-red-400/20 bg-red-400/10 text-red-200"
                  }`}
                >
                  {keyStatus}
                </p>
              )}

              {!keyValid && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 px-2">
                  <p className="text-[14px] text-slate-300">
                    Don&apos;t have a key?{" "}
                    <span className="font-bold text-white underline">
                      <Link href="/keys">Get one now</Link>
                    </span>
                  </p>
                </div>
              )}
            </section>
          )}

          {step === 2 && (
            <section className="rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Building2 size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Payout destination
                  </p>
                  <h2 className="mt-0.5 font-black text-white">Bank details</h2>
                  <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    Enter the account that will receive your approved payout.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="withdrawal-account-name"
                    className="mt-2 text-[15px] font-bold text-slate-100"
                  >
                    Account holder name
                  </Label>
                  <Input
                    id="withdrawal-account-name"
                    value={accountName}
                    onChange={(event) => setAccountName(event.target.value)}
                    className="mt-2 h-12 w-full rounded-[20px] border-[#1E4A7A]/40 bg-[#07172f] px-4 text-base font-semibold text-white shadow-inner transition-colors hover:border-[#14E5A5]/50 focus-visible:border-[#14E5A5] focus-visible:ring-2 focus-visible:ring-[#14E5A5]/30"
                    autoComplete="name"
                  />
                </div>
                <div>
                  <Label
                    htmlFor="withdrawal-bank"
                    className="mt-2 text-[15px] font-bold text-slate-100"
                  >
                    Bank name
                  </Label>
                  <Select value={bankName} onValueChange={setBankName}>
                    <SelectTrigger
                      id="withdrawal-bank"
                      className="mt-2 h-12 w-full rounded-[20px] border-[#1E4A7A]/40 bg-[#07172f] px-4 text-base font-semibold text-white shadow-inner transition-colors hover:border-[#14E5A5]/50 focus-visible:border-[#14E5A5] focus-visible:ring-2 focus-visible:ring-[#14E5A5]/30 data-[size=default]:h-13.5"
                    >
                      <SelectValue placeholder="Select bank" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72 px-2 border-[#1E4A7A] bg-[#0B1E3F] text-white">
                      {withdrawalBanks.map((bank) => (
                        <SelectItem
                          key={bank}
                          value={bank}
                          className="cursor-pointer my-2 text-[16px] tracking-[0.07px] px-4 py-3.5 rounded-[20px] focus:bg-[#14E5A5]/70 focus:text-white"
                        >
                          {bank}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label
                    htmlFor="withdrawal-account-number"
                    className="mt-2 text-[15px] font-bold text-slate-300"
                  >
                    10-digit account number
                  </Label>
                  <Input
                    id="withdrawal-account-number"
                    value={accountNumber}
                    onChange={(event) =>
                      setAccountNumber(
                        event.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    inputMode="numeric"
                    className="mt-2 h-12 w-full rounded-[20px] border-[#1E4A7A]/40 bg-[#07172f] px-4 text-base font-semibold text-white shadow-inner transition-colors hover:border-[#14E5A5]/50 focus-visible:border-[#14E5A5] focus-visible:ring-2 focus-visible:ring-[#14E5A5]/30"
                    placeholder="0000000000"
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                {/* <Button
                  variant="outline"
                  onClick={() => setStep(1)}
                  className="h-12 rounded-[20px] border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button> */}
                <Button
                  disabled={
                    !bankName ||
                    !accountName.trim() ||
                    accountNumber.length !== 10
                  }
                  onClick={() =>
                    transitionToStep(
                      3,
                      "Checking bank details…",
                      "Please wait while we check and secure your payout bank details…",
                    )
                  }
                  className="h-12 rounded-[20px] flex-1 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  Place Withdrwawal
                </Button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="mt-2 rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5 sm:p-5">
              <div className="flex items-start gap-3">
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                    premium
                      ? "bg-[#14E5A5]/10 text-[#14E5A5]"
                      : "bg-amber-400/10 text-amber-300"
                  }`}
                >
                  {premium ? (
                    <ShieldCheck size={19} />
                  ) : (
                    <ShieldAlert size={19} />
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Eligibility
                  </p>
                  <h2 className="mt-1 font-black text-white">
                    Membership verification
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    An active, admin-approved membership is required to
                    withdraw. You Must be a member to be eligible for
                    withdrawals
                  </p>
                </div>
              </div>

              {membershipLoading ? (
                <p className="mt-4 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-3 text-sm text-slate-400">
                  Checking your membership…
                </p>
              ) : membershipError ? (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-semibold text-red-200"
                >
                  Membership status could not be verified: {membershipError}
                </p>
              ) : premium ? (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#14E5A5]/20 bg-[#14E5A5]/[0.07] p-3">
                  <Check size={17} className="shrink-0 text-[#14E5A5]" />
                  <p className="text-sm font-bold text-[#b9f9e7]">
                    {membershipName} membership verified
                  </p>
                </div>
              ) : (
                <div className="mt-6 rounded-[20px] border border-amber-400/20 bg-amber-400/[0.07] p-5">
                  <p className="text-sm font-black text-amber-200">
                    Upgrade required
                  </p>
                  <p className="mt-1 text-[12px] leading-5 text-slate-300">
                    Choose a plan and wait for approval before continuing.
                  </p>
                  <Button
                    asChild
                    size="sm"
                    className="mt-3 p-6 py-8 rounded-[20px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                  >
                    <Link href="/upgrade" className="text-[12px]">
                      Join Nnexora membership plan
                    </Link>
                  </Button>
                </div>
              )}

              <div className="mt-4 flex gap-2">
                {/* <Button
                  variant="outline"
                  onClick={() => setStep(2)}
                  className="h-12 rounded-[20px] border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button> */}
                <Button
                  disabled={
                    membershipLoading || Boolean(membershipError) || !premium
                  }
                  onClick={() =>
                    transitionToStep(
                      4,
                      "Confirming membership eligibility…",
                      "Please wait while we confirm your membership eligibility…",
                    )
                  }
                  className="h-12 flex-1 rounded-[20px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  Review Your account details
                </Button>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="mt-2 rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Building2 size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Review
                  </p>
                  <h2 className="mt-0.5 font-black text-white">
                    Confirm payout account
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    Check these details carefully before continuing with your
                    withdrawal.
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-[20px] border border-[#1E4A7A]/20 bg-[#07172f] p-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-xs font-black uppercase tracking-wider text-[#14E5A5]">
                    Payout account
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(2)}
                    className="h-9 rounded-xl border-[#1E4A7A] bg-transparent px-3 text-xs font-bold text-slate-200 hover:bg-white/5 hover:text-white"
                  >
                    Edit
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="flex justify-between mt-0 items-center">
                    <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                      Bank
                    </p>
                    <p className="mt-1 break-words text-[15px] font-bold text-white/90 w-50 text-end">
                      {bankName}
                    </p>
                  </div>
                  <div className="flex justify-between mt-4 items-center">
                    <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                      Account name
                    </p>
                    <p className="mt-1 break-words text-[15px] font-bold text-white">
                      {accountName}
                    </p>
                  </div>
                  <div className="flex justify-between mt-4 items-center">
                    <p className="text-[11px] font-bold uppercase tracking-[0] text-slate-500">
                      Account number
                    </p>
                    <p className="mt-1 font-mono text-[15px] font-bold tracking-wide text-white">
                      {accountNumber}
                    </p>
                  </div>
                </div>
              </div>

              <Button
                onClick={() => setPaymentWarningOpen(true)}
                className="mt-4 h-12 w-full rounded-[20px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
              >
                Confirm Details and Cashout
              </Button>
            </section>
          )}

          {step === 5 && (
            <section className="mt-2 rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Banknote size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Cashout
                  </p>
                  <h2 className="mt-1 font-black text-white">
                    Enter Withdrawal Amount
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    Enter the withdrawal amount, pay the applicable fee, and
                    upload its payment proof.
                  </p>
                </div>
              </div>

              <div className="mt-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label
                    htmlFor="withdrawal-amount"
                    className="text-[15px] font-bold text-slate-300"
                  >
                    Amount to withdraw
                  </Label>
                  {minimumWithdrawal !== null && (
                    <span className="text-[10px] font-semibold text-slate-500">
                      Minimum ₦{minimumWithdrawal.toLocaleString("en-NG")}
                    </span>
                  )}
                </div>
                <Input
                  id="withdrawal-amount"
                  value={amount}
                  onChange={(event) =>
                    setAmount(event.target.value.replace(/\D/g, ""))
                  }
                  inputMode="numeric"
                  className="mt-2 h-12 rounded-[20px] px-6 border-[#1E4A7A] bg-[#07172f] text-lg font-bold text-white placeholder:text-slate-500"
                  placeholder="Enter amount"
                />
              </div>

              {settingsLoading ? (
                <p className="mt-3 text-xs text-slate-400">
                  Loading withdrawal fee…
                </p>
              ) : fee === null ||
                minimumWithdrawal === null ||
                settingsError ? (
                <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80">
                  Fee and payout estimates are unavailable until valid
                  withdrawal settings are loaded.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="mt-2 h-18 rounded-[20px] px-6 border border-[#1E4A7A]/30 bg-[#07172f] p-3">
                    <p className="text-[14px] font-bold  tracking-wider text-slate-500">
                      Withdrawal
                    </p>
                    <p className="mt-1 text-sm font-black text-white">
                      ₦{numericAmount.toLocaleString("en-NG")}
                    </p>
                  </div>
                  <div className="mt-2 h-18 rounded-[20px] px-6  border border-amber-400/15 bg-amber-400/[0.06] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200/70">
                      Transaction fee · {feePercent}%
                    </p>
                    <p className="mt-1 text-sm font-black text-amber-200">
                      ₦{fee.toLocaleString("en-NG")}
                    </p>
                  </div>
                  {/* <div className="rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Payout
                    </p>
                    <p className="mt-1 text-sm font-black text-[#14E5A5]">
                      ₦{numericAmount.toLocaleString("en-NG")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#14E5A5]/20 bg-[#14E5A5]/[0.06] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]/70">
                      Total funds needed
                    </p>
                    <p className="mt-1 text-sm font-black text-white">
                      ₦{(numericAmount + fee).toLocaleString("en-NG")}
                    </p>
                  </div> */}
                  <p className="mt-3 leading-6 col-span-2 text-[14px] leading-5 text-slate-500">
                    The payout is reserved from your earned balance. Pay the
                    transaction fee separately to the official account below.
                  </p>
                </div>
              )}

              <div className="mt-8">
                <p className="text-[14px] font-bold text-slate-300">
                  Official fee payment account
                </p>
                {feeAccountsLoading ? (
                  <p className="mt-2 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-3 text-sm text-slate-400">
                    Loading fee accounts…
                  </p>
                ) : feeAccountsError ? (
                  <p
                    role="alert"
                    className="mt-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
                  >
                    Fee accounts could not be loaded: {feeAccountsError}
                  </p>
                ) : feeAccounts.length ? (
                  <div className="mt-5 space-y-2">
                    {feeAccounts.map((account) => (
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
                  <p className="mt-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80">
                    A withdrawal-fee account has not been configured yet.
                  </p>
                )}
              </div>

              <div className="mt-8">
                <Label
                  htmlFor="withdrawal-fee-proof"
                  className="text-[14px] font-bold text-slate-300"
                >
                  Fee payment screenshot
                </Label>
                <label
                  htmlFor="withdrawal-fee-proof"
                  className="mt-1.5 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#1E4A7A] bg-[#07172f] px-3 py-2 text-center text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/50"
                >
                  <Upload size={17} className="shrink-0 text-[#14E5A5] rounded-[20px" />
                  <span className="max-w-[220px] truncate">
                    {feeFile?.name ?? "Choose image or PDF"}
                  </span>
                  <input
                    id="withdrawal-fee-proof"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="sr-only rouonded-[20px]"
                    onChange={(event) => {
                      setFeeFile(event.target.files?.[0] ?? null)
                      setProofUploadError("");
                    }}
                  />
                </label>
                {proofUploadError && (
                  <p
                    role="alert"
                    className="mt-2 text-sm font-semibold text-red-300"
                  >
                    {proofUploadError} Your request was created; retry the proof
                    upload below and do not submit another withdrawal.
                  </p>
                )}
              </div>

              <div className="mt-4 flex gap-2">
                {/* <Button
                  variant="outline"
                  onClick={() => setStep(4)}
                  className="h-12 rounded-[20px] border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button> */}
                <Button
                  disabled={
                    pendingProofRequest
                      ? !feeFile || uploadingProof
                      : settingsLoading ||
                        settingsError !== "" ||
                        minimumWithdrawal === null ||
                        numericAmount < minimumWithdrawal ||
                        feeAccountsLoading ||
                        Boolean(feeAccountsError) ||
                        !feeFile ||
                        feeAccounts.length === 0 ||
                        submitting ||
                        creationUnknown
                  }
                  onClick={() =>
                    pendingProofRequest
                      ? void retryFeeProof()
                      : void submitWithdrawal()
                  }
                  className="h-12 flex-1 rounded-[20px] bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  {submitting
                    ? "Submitting…"
                    : uploadingProof
                      ? "Uploading receipt…"
                      : pendingProofRequest
                        ? "Retry fee proof upload"
                        : "Receive payment"}
                </Button>
              </div>
            </section>
          )}
        </section>
      )}

      <section className="mx-auto w-full max-w-3xl rounded-[24px] border border-[#1E4A7A]/10 bg-[#0B1E3F]/90 p-5">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
            <Clock3 size={19} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
              History
            </p>
            <div className="mt-0.5 flex items-center justify-between gap-3">
              <h2 className="font-black text-white">Recent withdrawals</h2>
              {withdrawals.length > 0 && (
                <span className="shrink-0 rounded-full border border-[#1E4A7A] bg-[#07172f] px-2.5 py-1 text-[10px] font-bold text-slate-300">
                  {withdrawals.length}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] leading-5 text-slate-400">
              Track your requests and check their latest status.
            </p>
          </div>
        </div>

        {historyLoading ? (
          <p className="mt-4 rounded-xl border border-[#1E4A7A]/40 bg-[#07172f] p-4 text-sm leading-6 text-slate-400">
            Loading your withdrawal history…
          </p>
        ) : historyError ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-semibold leading-6 text-red-300"
          >
            {historyError}
          </p>
        ) : withdrawals.length ? (
          <div className="mt-4 space-y-3">
            {withdrawals.map((withdrawal) => {
              const normalizedStatus = withdrawal.status
                .toLowerCase()
                .replaceAll("_", " ")
                .replaceAll("-", " ");
              const statusTone = ["approved", "completed", "paid"].includes(
                normalizedStatus,
              )
                ? "border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]"
                : normalizedStatus.includes("reject")
                  ? "border-red-400/20 bg-red-400/10 text-red-300"
                  : ["pending", "under review"].includes(normalizedStatus)
                    ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
                    : "border-[#1E4A7A]/60 bg-[#102954] text-slate-300";

              return (
                <Link
                  href={`/withdraw/receipt/${encodeURIComponent(withdrawal.id)}`}
                  key={withdrawal.id}
                  aria-label={`View withdrawal receipt ${withdrawal.reference || withdrawal.id}, status ${normalizedStatus}`}
                  className="block rounded-2xl border border-[#1E4A7A]/50 bg-[#07172f] p-4 transition hover:border-[#14E5A5]/40 hover:bg-[#0a1c39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14E5A5]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Reference
                      </p>
                      <p className="mt-1 truncate text-sm font-bold leading-5 text-white">
                        {withdrawal.reference || "Withdrawal request"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold capitalize ${statusTone}`}
                    >
                      {normalizedStatus}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-t border-[#1E4A7A]/40 pt-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Payout amount
                      </p>
                      <p className="mt-1 text-lg font-black leading-6 text-white">
                        ₦
                        {Number(
                          withdrawal.net_payout ?? withdrawal.requested_amount,
                        ).toLocaleString("en-NG")}
                      </p>
                    </div>
                    <div className="text-left text-xs leading-5 text-slate-400 sm:text-right">
                      <p>
                        Fee ₦{Number(withdrawal.fee).toLocaleString("en-NG")}
                      </p>
                      <p>
                        {new Date(withdrawal.created_at).toLocaleDateString(
                          "en-NG",
                          { timeZone: "Africa/Lagos" },
                        )}
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-[#1E4A7A]/40 bg-[#07172f] p-4 text-sm leading-6 text-slate-400">
            Your submitted withdrawal requests will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
