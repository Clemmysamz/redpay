"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, Building2, Check, Clock3, KeyRound, ShieldAlert, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import PaymentWarningDialog from "@/components/PaymentWarningDialog";

type FeeAccount = { account_name:string; bank_name:string; account_number:string; payment_purpose:string };
type Withdrawal = { id:string; reference:string|null; requested_amount:number|string; fee:number|string; net_payout:number|string|null; status:string; created_at:string };
type WithdrawalRequest = { id: string; reference?: string | null };

export default function WithdrawPage() {
  const stepLabels = ["Key", "Membership", "Bank", "Review"];
  const [step, setStep] = useState(1);
  const [paymentWarningOpen, setPaymentWarningOpen] = useState(false);
  const [key, setKey] = useState("");
  const [keyStatus, setKeyStatus] = useState("");
  const [keyValid, setKeyValid] = useState(false);
  const [premium, setPremium] = useState(false);
  const [membershipName, setMembershipName] = useState("");
  const [membershipError, setMembershipError] = useState("");
  const [feePercent, setFeePercent] = useState<number | null>(null);
  const [minimumWithdrawal, setMinimumWithdrawal] = useState<number | null>(null);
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
  const [pendingProofRequest, setPendingProofRequest] = useState<WithdrawalRequest | null>(null);
  const [proofUploadError, setProofUploadError] = useState("");
  const [creationUnknown, setCreationUnknown] = useState(false);
  const [requestToken, setRequestToken] = useState<string | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const numericAmount = Number(amount) || 0;
  const fee = feePercent === null
    ? null
    : Math.round((numericAmount * feePercent / 100 + Number.EPSILON) * 100) / 100;

  useEffect(() => {
    const controller = new AbortController();
    const requestOptions = { cache: "no-store" as const, signal: controller.signal };

    fetch("/api/me/membership", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load membership");
      const plan=body.membership?.plan;
      const name=String(Array.isArray(plan)?plan[0]?.plan_name:plan?.plan_name??"");
      setMembershipName(name);
      setPremium(Boolean(body.membership)&&name.toLowerCase()!=="starter"&&name.toLowerCase()!=="basic");
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase membership",error);
      setMembershipError(error instanceof Error?error.message:"Could not load membership status");
      toast.error(error instanceof Error?error.message:"Could not load membership status");
    }).finally(()=>{if(!controller.signal.aborted)setMembershipLoading(false);});

    fetch("/api/catalog", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load withdrawal settings");
      if(body.errors?.settings)throw new Error(body.errors.settings);
      const settings=body.settings??{};
      const loadedFeePercent=Number(settings.withdrawalFeePercent);
      const loadedMinimumWithdrawal=Number(settings.minimumWithdrawal);
      if(!Number.isFinite(loadedFeePercent)||loadedFeePercent<0||loadedFeePercent>100||
        !Number.isFinite(loadedMinimumWithdrawal)||loadedMinimumWithdrawal<=0){
        throw new Error("Valid withdrawal fee and minimum amount are not configured.");
      }
      setFeePercent(loadedFeePercent);
      setMinimumWithdrawal(loadedMinimumWithdrawal);
      setSettingsError("");
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase settings",error);
      setSettingsError(error instanceof Error?error.message:"Could not load withdrawal settings");
    }).finally(()=>{if(!controller.signal.aborted)setSettingsLoading(false);});

    fetch("/api/bank-accounts", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load fee accounts");
      return body;
    }).then((body)=>{
      setFeeAccounts((body.accounts ?? []).filter((account:FeeAccount)=>account.payment_purpose?.toLowerCase().includes("withdrawal")));
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase bank accounts",error);
      setFeeAccountsError(error instanceof Error?error.message:"Could not load fee accounts");
      toast.error(error instanceof Error?error.message:"Could not load fee accounts");
    }).finally(()=>{if(!controller.signal.aborted)setFeeAccountsLoading(false);});

    fetch("/api/me/withdrawals", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load withdrawal history");
      setWithdrawals(body.withdrawals??[]);
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase withdrawal history",error);
      setHistoryError(error instanceof Error?error.message:"Could not load withdrawal history");
      toast.error(error instanceof Error?error.message:"Could not load withdrawal history");
    }).finally(()=>{if(!controller.signal.aborted)setHistoryLoading(false);});

    return () => controller.abort();
  }, []);

  async function validateKey() {
    setKeyStatus("");
    setCheckingKey(true);
    setKeyValid(false);
    try {
      const response=await fetch("/api/withdrawals/validate-key",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({code:key}),
      });
      const body=await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to verify key.");
      setKeyStatus(body.message ?? "Key verification completed.");
      setKeyValid(Boolean(body.valid));
    } catch (error) {
      const message=error instanceof Error?error.message:"Unable to verify key.";
      setKeyStatus(message);
      toast.error(message);
    } finally {
      setCheckingKey(false);
    }
  }

  async function uploadFeeProof(withdrawalId: string, file: File) {
    const form=new FormData();
    form.set("withdrawalId",withdrawalId);
    form.set("proof",file);
    const response=await fetch("/api/withdrawals/fee-proof",{method:"POST",body:form});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error??"Fee proof could not be uploaded");
  }

  async function refreshHistory() {
    const response=await fetch("/api/me/withdrawals",{cache:"no-store"});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error??"Could not refresh withdrawal history");
    setWithdrawals(body.withdrawals??[]);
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
    if (!keyValid) { toast.error("A valid key is required."); return; }
    if (!premium) { toast.error("Premium membership approval is required."); return; }
    if (!bankName || !accountName || !/^\d{10}$/.test(accountNumber) || numericAmount < minimumWithdrawal || !feeFile) {
      toast.error("Complete valid bank and withdrawal details.");
      return;
    }
    setSubmitting(true);
    try {
      const currentRequestToken = requestToken ?? crypto.randomUUID();
      setRequestToken(currentRequestToken);
      const response=await fetch("/api/withdrawals/submit",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          code:key,
          amount:numericAmount,
          bankName,
          accountName,
          accountNumber,
          requestToken:currentRequestToken,
        }),
      });
      const body=await response.json();
      if (!response.ok) {
        setRequestToken(null);
        throw new Error(body.error ?? "Withdrawal could not be submitted.");
      }
      if(typeof body.withdrawal?.id!=="string") {
        setCreationUnknown(true);
        throw new Error("The withdrawal was created but no request ID was returned. Do not resubmit; contact support.");
      }
      setRequestToken(null);

      const createdRequest: WithdrawalRequest={
        id:body.withdrawal.id,
        reference:typeof body.withdrawal.payout_reference==="string"
          ? body.withdrawal.payout_reference
          : typeof body.withdrawal.reference==="string"
            ? body.withdrawal.reference
            : null,
      };
      setPendingProofRequest(createdRequest);
      setProofUploadError("");

      try {
        await uploadFeeProof(createdRequest.id,feeFile);
      } catch (error) {
        const message=error instanceof Error?error.message:"Fee proof could not be uploaded";
        setProofUploadError(message);
        toast.error(`Request ${createdRequest.reference ?? createdRequest.id} was created, but its fee proof failed. Retry the upload below; do not submit another request.`);
        return;
      }

      setPendingProofRequest(null);
      setSubmitted(true);
      toast.success("Withdrawal request and fee proof submitted.");
      try {
        await refreshHistory();
      } catch (error) {
        console.error("[Withdraw] Failed to refresh Supabase withdrawal history",error);
      }
    } catch (error) {
      const message=error instanceof Error?error.message:"Withdrawal could not be submitted.";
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
      await uploadFeeProof(pendingProofRequest.id,feeFile);
      setPendingProofRequest(null);
      setSubmitted(true);
      toast.success("Fee proof uploaded. Your withdrawal request is under review.");
      try {
        await refreshHistory();
      } catch (error) {
        console.error("[Withdraw] Failed to refresh Supabase withdrawal history",error);
      }
    } catch (error) {
      const message=error instanceof Error?error.message:"Fee proof could not be uploaded";
      setProofUploadError(message);
      toast.error(message);
    } finally {
      setUploadingProof(false);
    }
  }

  return (
    <div className="space-y-5">
      <PaymentWarningDialog
        open={paymentWarningOpen}
        onOpenChange={setPaymentWarningOpen}
        onContinue={() => {
          setStep(4);
          setPaymentWarningOpen(false);
        }}
      />
      <section className="relative overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] via-[#0B1E3F] to-[#07172f] p-4 sm:p-6">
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
            <p className="mt-1.5 text-sm leading-5 text-slate-300">
              Complete four quick steps to submit your withdrawal for review.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 sm:max-w-48">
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

      {pendingProofRequest && !submitted && (
        <section className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4">
          <h2 className="font-black text-amber-200">
            Withdrawal created — fee proof still needed
          </h2>
          <p className="mt-1.5 text-sm text-amber-100/80">
            Request {pendingProofRequest.reference ?? pendingProofRequest.id} is
            saved. Upload its receipt here; do not submit another withdrawal.
          </p>
          {proofUploadError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-300">
              {proofUploadError}
            </p>
          )}
          <label
            htmlFor="retry-fee-proof"
            className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-[#07172f] px-4 py-4 text-sm font-bold text-slate-200"
          >
            <Upload size={17} className="text-amber-300" />
            <span className="max-w-[220px] truncate">
              {feeFile?.name ?? "Choose fee payment screenshot"}
            </span>
            <input
              id="retry-fee-proof"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(event) => setFeeFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <Button
            disabled={!feeFile || uploadingProof}
            onClick={retryFeeProof}
            className="mt-3 h-10 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
          >
            {uploadingProof ? "Uploading receipt…" : "Retry fee proof upload"}
          </Button>
        </section>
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
          <div
            className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-3 sm:p-4"
            aria-label={`Step ${step} of 4`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-black uppercase tracking-wider text-white">
                Step {step} of 4
              </p>
              <p className="text-xs font-bold text-[#14E5A5]">
                {stepLabels[step - 1]}
              </p>
            </div>
            <div
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={4}
              aria-valuenow={step}
              aria-label={`Step ${step} of 4`}
              className="mt-3 grid grid-cols-4 gap-1.5"
            >
              {[1, 2, 3, 4].map((item) => (
                <span
                  key={item}
                  className={`h-1.5 rounded-full ${
                    item <= step ? "bg-[#14E5A5]" : "bg-[#1E4A7A]/70"
                  }`}
                />
              ))}
            </div>
            <ol className="mt-2 grid grid-cols-4 gap-1">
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
          </div>

          {step === 1 && (
            <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <KeyRound size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Step 1 · Verify access
                  </p>
                  <h2 className="mt-0.5 font-black text-white">
                    Enter your withdrawal key
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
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
                    className="mt-1.5 h-10 border-[#1E4A7A] bg-[#07172f] uppercase text-white placeholder:text-slate-500"
                    placeholder="16 character key"
                    autoComplete="off"
                  />
                </div>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 shrink-0 border-[#1E4A7A] bg-[#07172f] text-slate-200 hover:bg-[#102954] hover:text-white"
                >
                  <Link href="/keys">Get a key</Link>
                </Button>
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

              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  disabled={checkingKey || key.length !== 16}
                  onClick={validateKey}
                  variant="outline"
                  className="h-10 border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  {checkingKey ? "Verifying…" : "Verify key"}
                </Button>
                <Button
                  disabled={!keyValid}
                  onClick={() => setStep(2)}
                  className="h-10 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  Continue
                </Button>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                    premium
                      ? "bg-[#14E5A5]/10 text-[#14E5A5]"
                      : "bg-amber-400/10 text-amber-300"
                  }`}
                >
                  {premium ? <ShieldCheck size={19} /> : <ShieldAlert size={19} />}
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Step 2 · Eligibility
                  </p>
                  <h2 className="mt-0.5 font-black text-white">
                    Membership verification
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    An active, admin-approved membership is required to
                    withdraw.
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
                <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3">
                  <p className="text-sm font-black text-amber-200">
                    Upgrade required
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-300">
                    Choose a plan and wait for approval before continuing.
                  </p>
                  <Button
                    asChild
                    size="sm"
                    className="mt-3 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                  >
                    <Link href="/upgrade">View membership plans</Link>
                  </Button>
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setStep(1)}
                  className="h-10 border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button>
                <Button
                  disabled={membershipLoading || Boolean(membershipError) || !premium}
                  onClick={() => setStep(3)}
                  className="h-10 flex-1 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  Continue to bank details
                </Button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Building2 size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Step 3 · Payout destination
                  </p>
                  <h2 className="mt-0.5 font-black text-white">Bank details</h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Enter the account that will receive your approved payout.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="withdrawal-account-name"
                    className="text-xs font-bold text-slate-300"
                  >
                    Account holder name
                  </Label>
                  <Input
                    id="withdrawal-account-name"
                    value={accountName}
                    onChange={(event) => setAccountName(event.target.value)}
                    className="mt-1.5 h-10 border-[#1E4A7A] bg-[#07172f] text-white"
                    autoComplete="name"
                  />
                </div>
                <div>
                  <Label
                    htmlFor="withdrawal-bank"
                    className="text-xs font-bold text-slate-300"
                  >
                    Bank name
                  </Label>
                  <Select value={bankName} onValueChange={setBankName}>
                    <SelectTrigger
                      id="withdrawal-bank"
                      className="mt-1.5 h-10 w-full border-[#1E4A7A] bg-[#07172f] text-white"
                    >
                      <SelectValue placeholder="Select bank" />
                    </SelectTrigger>
                    <SelectContent className="border-[#1E4A7A] bg-[#0B1E3F] text-white">
                      <SelectItem value="Access Bank" className="focus:bg-white/10 focus:text-white">Access Bank</SelectItem>
                      <SelectItem value="GTBank" className="focus:bg-white/10 focus:text-white">GTBank</SelectItem>
                      <SelectItem value="Zenith Bank" className="focus:bg-white/10 focus:text-white">Zenith Bank</SelectItem>
                      <SelectItem value="United Bank for Africa" className="focus:bg-white/10 focus:text-white">United Bank for Africa</SelectItem>
                      <SelectItem value="First Bank" className="focus:bg-white/10 focus:text-white">First Bank</SelectItem>
                      <SelectItem value="Opay" className="focus:bg-white/10 focus:text-white">Opay</SelectItem>
                      <SelectItem value="Moniepoint" className="focus:bg-white/10 focus:text-white">Moniepoint</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label
                    htmlFor="withdrawal-account-number"
                    className="text-xs font-bold text-slate-300"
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
                    className="mt-1.5 h-10 border-[#1E4A7A] bg-[#07172f] text-white"
                    placeholder="0000000000"
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setStep(2)}
                  className="h-10 border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button>
                <Button
                  disabled={
                    !bankName ||
                    !accountName.trim() ||
                    accountNumber.length !== 10
                  }
                  onClick={() => setPaymentWarningOpen(true)}
                  className="h-10 flex-1 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  Continue to review
                </Button>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Banknote size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14E5A5]">
                    Step 4 · Confirm and submit
                  </p>
                  <h2 className="mt-0.5 font-black text-white">
                    Amount and fee
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Enter your withdrawal amount and upload proof of the
                    separate fee payment.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label
                    htmlFor="withdrawal-amount"
                    className="text-xs font-bold text-slate-300"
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
                  className="mt-1.5 h-11 border-[#1E4A7A] bg-[#07172f] text-lg font-bold text-white placeholder:text-slate-500"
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
                  <div className="rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Withdrawal
                    </p>
                    <p className="mt-1 text-sm font-black text-white">
                      ₦{numericAmount.toLocaleString("en-NG")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.06] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200/70">
                      Separate fee · {feePercent}%
                    </p>
                    <p className="mt-1 text-sm font-black text-amber-200">
                      ₦{fee.toLocaleString("en-NG")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E4A7A]/50 bg-[#07172f] p-3">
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
                  </div>
                  <p className="col-span-2 text-[11px] leading-5 text-slate-500">
                    The payout is reserved from your earned balance. Pay the
                    fee separately to the official account below.
                  </p>
                </div>
              )}

              <div className="mt-4">
                <p className="text-xs font-bold text-slate-300">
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
                  <div className="mt-2 space-y-2">
                    {feeAccounts.map((account) => (
                      <div
                        key={account.account_number}
                        className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172f] p-3"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Send the fee from {bankName} to
                        </p>
                        <p className="mt-1 text-sm font-black text-white">
                          {account.bank_name} · {account.account_number}
                        </p>
                        <p className="text-xs text-slate-300">
                          {account.account_name}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80">
                    A withdrawal-fee account has not been configured yet.
                  </p>
                )}
              </div>

              <div className="mt-4">
                <Label
                  htmlFor="withdrawal-fee-proof"
                  className="text-xs font-bold text-slate-300"
                >
                  Fee payment screenshot
                </Label>
                <label
                  htmlFor="withdrawal-fee-proof"
                  className="mt-1.5 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#1E4A7A] bg-[#07172f] px-3 py-2 text-center text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/50"
                >
                  <Upload size={17} className="shrink-0 text-[#14E5A5]" />
                  <span className="max-w-[220px] truncate">
                    {feeFile?.name ?? "Choose image or PDF"}
                  </span>
                  <input
                    id="withdrawal-fee-proof"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="sr-only"
                    onChange={(event) =>
                      setFeeFile(event.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>

              <div className="mt-4 flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setStep(3)}
                  className="h-10 border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
                >
                  <ArrowLeft size={15} className="mr-1.5" />
                  Back
                </Button>
                <Button
                  disabled={
                    settingsLoading ||
                    settingsError !== "" ||
                    minimumWithdrawal === null ||
                    numericAmount < minimumWithdrawal ||
                    feeAccountsLoading ||
                    Boolean(feeAccountsError) ||
                    !feeFile ||
                    feeAccounts.length === 0 ||
                    submitting ||
                    Boolean(pendingProofRequest) ||
                    creationUnknown
                  }
                  onClick={submitWithdrawal}
                  className="h-10 flex-1 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
                >
                  {submitting ? "Submitting…" : "Submit for review"}
                </Button>
              </div>
            </section>
          )}
        </section>
      )}

      <section className="mx-auto w-full max-w-3xl rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-black text-white">Recent withdrawals</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              View your requests and their latest status.
            </p>
          </div>
          {withdrawals.length > 0 && (
            <span className="rounded-full border border-[#1E4A7A] bg-[#07172f] px-2.5 py-1 text-[10px] font-bold text-slate-300">
              {withdrawals.length}
            </span>
          )}
        </div>
        {historyLoading ? (
          <p className="mt-3 text-sm text-slate-400">
            Loading request history…
          </p>
        ) : historyError ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-300">
            {historyError}
          </p>
        ) : withdrawals.length ? (
          <div className="mt-2 divide-y divide-[#1E4A7A]/50">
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
                    : "border-[#1E4A7A] bg-[#07172f] text-slate-300";

              return (
                <article
                  key={withdrawal.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {withdrawal.reference || "Withdrawal request"} · payout
                      {" "}₦
                      {Number(
                        withdrawal.net_payout ?? withdrawal.requested_amount,
                      ).toLocaleString("en-NG")}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Fee ₦{Number(withdrawal.fee).toLocaleString("en-NG")} ·{" "}
                      {new Date(withdrawal.created_at).toLocaleDateString(
                        "en-NG",
                        { timeZone: "Africa/Lagos" },
                      )}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold capitalize ${statusTone}`}
                  >
                    {normalizedStatus}
                  </span>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-400">
            Submitted withdrawal requests will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
