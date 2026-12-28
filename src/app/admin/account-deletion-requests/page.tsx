"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type DeletionRequest = {
  id: string;
  user_id: string;
  status: string;
  reason: string | null;
  requested_at: string;
  processed_at: string | null;
  processed_by: string | null;
  admin_note: string | null;
};

type RequestProfile = {
  id: string;
  full_name: string | null;
  username: string | null;
};

type RequestFilter =
  | "all"
  | "pending"
  | "processing"
  | "completed"
  | "rejected";

const API_PAGE_SIZE = 500;
const filters: Array<{ value: RequestFilter; label: string }> = [
  { value: "all", label: "All requests" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
];

function normalizeStatus(status: string) {
  return status.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
}

function statusTone(status: string) {
  switch (normalizeStatus(status)) {
    case "pending":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "processing":
      return "border-sky-200 bg-sky-50 text-sky-700";
    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "rejected":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminAccountDeletionRequests() {
  const [requests, setRequests] = useState<DeletionRequest[]>([]);
  const [profiles, setProfiles] = useState<RequestProfile[]>([]);
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DeletionRequest | null>(null);
  const [approveTarget, setApproveTarget] = useState<DeletionRequest | null>(null);
  const [rejectionNote, setRejectionNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadRequests() {
      setLoading(true);
      setError("");

      try {
        const allRequests: DeletionRequest[] = [];
        const profilesById = new Map<string, RequestProfile>();
        let total = 0;

        do {
          const response = await fetch(
            `/api/admin/account-deletion-requests?limit=${API_PAGE_SIZE}&offset=${allRequests.length}`,
            { cache: "no-store", signal: controller.signal },
          );
          const body = await response.json();
          if (!response.ok) {
            throw new Error(
              body.error ?? "Could not load account deletion requests",
            );
          }
          if (
            !Array.isArray(body.requests) ||
            !Array.isArray(body.profiles) ||
            typeof body.total !== "number"
          ) {
            throw new Error(
              "The account deletion request list returned an invalid response.",
            );
          }

          const batch = body.requests as DeletionRequest[];
          allRequests.push(...batch);
          for (const profile of body.profiles as RequestProfile[]) {
            profilesById.set(profile.id, profile);
          }
          total = body.total;
          if (batch.length === 0 && allRequests.length < total) {
            throw new Error(
              "Could not load the complete account deletion request list.",
            );
          }
        } while (allRequests.length < total);

        if (active) {
          setRequests(allRequests);
          setProfiles([...profilesById.values()]);
        }
      } catch (loadError) {
        if (active) {
          console.error(
            "[Admin account deletion requests] Failed to load records",
            loadError,
          );
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load account deletion requests",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRequests();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const profilesByUserId = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );
  const sortedRequests = useMemo(
    () =>
      [...requests].sort(
        (left, right) =>
          new Date(right.requested_at).getTime() -
          new Date(left.requested_at).getTime(),
      ),
    [requests],
  );
  const requestCounts = useMemo(() => {
    const counts: Record<RequestFilter, number> = {
      all: requests.length,
      pending: 0,
      processing: 0,
      completed: 0,
      rejected: 0,
    };
    for (const request of requests) {
      const status = normalizeStatus(request.status);
      switch (status) {
        case "pending":
          counts.pending += 1;
          break;
        case "processing":
          counts.processing += 1;
          break;
        case "completed":
          counts.completed += 1;
          break;
        case "rejected":
          counts.rejected += 1;
          break;
      }
    }
    return counts;
  }, [requests]);
  const visibleRequests =
    filter === "all"
      ? sortedRequests
      : sortedRequests.filter(
          (request) => normalizeStatus(request.status) === filter,
        );

  async function rejectDeletionRequest(requestId: string) {
    setProcessingId(requestId);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/admin/account-deletion-requests/${requestId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reject",
            adminNote: rejectionNote,
          }),
        },
      );

      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Could not reject this request.");
      }

      setActionMessage(
        body.message || "Account deletion request rejected successfully.",
      );
      setRejectTarget(null);
      setRejectionNote("");
      setReloadKey((current) => current + 1);
    } catch (rejectError) {
      setActionError(
        rejectError instanceof Error
          ? rejectError.message
          : "Could not reject this request.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function approveDeletionRequest(requestId: string) {
    setProcessingId(requestId);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/admin/account-deletion-requests/${requestId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve" }),
        },
      );

      const body = await response.json();
      if (!response.ok) {
        throw new Error(
          body.error || "Could not approve this account deletion request.",
        );
      }

      setActionMessage(
        body.message || "Account deletion request processed successfully.",
      );
      setApproveTarget(null);
      setReloadKey((current) => current + 1);
    } catch (approveError) {
      setActionError(
        approveError instanceof Error
          ? approveError.message
          : "Could not approve this account deletion request.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">
          Administration
        </p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">
          Account Deletion Requests
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View submitted requests and their review details.
        </p>
      </header>

      <section
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
      >
        <ShieldAlert size={19} className="mt-0.5 shrink-0 text-amber-600" />
        <div>
          <h2 className="text-sm font-black text-amber-900">
            Permanent account deletion
          </h2>
          <p className="mt-1 text-xs leading-5 text-amber-800">
            Approval archives and anonymises financial records before permanently
            deleting the Supabase authentication account. Review outstanding
            operations carefully before proceeding.
          </p>
        </div>
      </section>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {actionMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {actionMessage}
        </div>
      )}

      <div
        role="group"
        aria-label="Filter account deletion requests"
        className="flex flex-wrap gap-2"
      >
        {filters.map((item) => (
          <Button
            key={item.value}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
            className={
              filter === item.value
                ? "border-[#132238] bg-[#132238] text-white hover:bg-[#223854] hover:text-white"
                : "border-slate-200 bg-white text-slate-600"
            }
          >
            {item.label}
            <span className="ml-1 text-[10px] opacity-70">
              {requestCounts[item.value]}
            </span>
          </Button>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-400">
            Loading account deletion requests…
          </p>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 px-4 py-10 text-center"
          >
            <p className="text-sm font-bold text-red-600">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              <RefreshCw size={14} className="mr-1.5" />
              Try again
            </Button>
          </div>
        ) : visibleRequests.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">
            {filter === "all"
              ? "No account deletion requests have been submitted."
              : `No ${filter} account deletion requests.`}
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[1250px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Request ID</TableHead>
                    <TableHead>User ID</TableHead>
                    <TableHead>Full Name</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Request Date</TableHead>
                    <TableHead>Processed Date</TableHead>
                    <TableHead>Admin Note</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRequests.map((request) => {
                    const profile = profilesByUserId.get(request.user_id);
                    return (
                      <TableRow key={request.id}>
                        <TableCell className="max-w-[180px] break-all font-mono text-[10px] text-slate-500">
                          {request.id}
                        </TableCell>
                        <TableCell className="max-w-[180px] break-all font-mono text-[10px] text-slate-500">
                          {request.user_id}
                        </TableCell>
                        <TableCell className="font-bold text-[#132238]">
                          {profile?.full_name || "Profile unavailable"}
                        </TableCell>
                        <TableCell>
                          {profile?.username ? `@${profile.username}` : "—"}
                        </TableCell>
                        <TableCell className="max-w-[220px] whitespace-normal break-words text-xs text-slate-600">
                          {request.reason || "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`border capitalize ${statusTone(request.status)}`}
                          >
                            {request.status.replaceAll("_", " ").replaceAll("-", " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-500">
                          {formatDate(request.requested_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-500">
                          {formatDate(request.processed_at)}
                        </TableCell>
                        <TableCell className="max-w-[220px] whitespace-normal break-words text-xs text-slate-600">
                          {request.admin_note || "—"}
                        </TableCell>
                        <TableCell>
                          {["pending", "processing"].includes(
                            normalizeStatus(request.status),
                          ) ? (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={processingId === request.id}
                                onClick={() => {
                                  setActionError("");
                                  setActionMessage("");
                                  setApproveTarget(request);
                                }}
                              >
                                Approve
                              </Button>
                              {normalizeStatus(request.status) === "pending" && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={processingId === request.id}
                                  onClick={() => {
                                    setActionError("");
                                    setActionMessage("");
                                    setRejectionNote("");
                                    setRejectTarget(request);
                                  }}
                                >
                                  Reject
                                </Button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              No actions available
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="space-y-3 p-3 md:hidden">
              {visibleRequests.map((request) => {
                const profile = profilesByUserId.get(request.user_id);
                return (
                  <article
                    key={request.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-black text-[#132238]">
                          {profile?.full_name || "Profile unavailable"}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {profile?.username ? `@${profile.username}` : "—"}
                        </p>
                      </div>
                      <Badge
                        className={`shrink-0 border capitalize ${statusTone(request.status)}`}
                      >
                        {request.status.replaceAll("_", " ").replaceAll("-", " ")}
                      </Badge>
                    </div>
                    <dl className="mt-3 space-y-2 text-xs">
                      <div>
                        <dt className="font-bold text-slate-500">Request ID</dt>
                        <dd className="break-all font-mono text-[10px] text-slate-700">
                          {request.id}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-bold text-slate-500">User ID</dt>
                        <dd className="break-all font-mono text-[10px] text-slate-700">
                          {request.user_id}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-bold text-slate-500">Reason</dt>
                        <dd className="whitespace-pre-wrap break-words text-slate-700">
                          {request.reason || "—"}
                        </dd>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <dt className="font-bold text-slate-500">
                            Requested
                          </dt>
                          <dd className="text-slate-700">
                            {formatDate(request.requested_at)}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-slate-500">
                            Processed
                          </dt>
                          <dd className="text-slate-700">
                            {formatDate(request.processed_at)}
                          </dd>
                        </div>
                      </div>
                      <div>
                        <dt className="font-bold text-slate-500">Admin note</dt>
                        <dd className="whitespace-pre-wrap break-words text-slate-700">
                          {request.admin_note || "—"}
                        </dd>
                      </div>
                    </dl>
                    {["pending", "processing"].includes(
                      normalizeStatus(request.status),
                    ) && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={processingId === request.id}
                          onClick={() => {
                            setActionError("");
                            setActionMessage("");
                            setApproveTarget(request);
                          }}
                        >
                          Approve
                        </Button>
                        {normalizeStatus(request.status) === "pending" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={processingId === request.id}
                            onClick={() => {
                              setActionError("");
                              setActionMessage("");
                              setRejectionNote("");
                              setRejectTarget(request);
                            }}
                          >
                            Reject
                          </Button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      <AlertDialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open && processingId === null) {
            setApproveTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete this account?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The user is checked for outstanding
              financial operations, then eligible records are archived and
              anonymised before the authentication account is deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={processingId !== null}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={processingId !== null}
              onClick={() => {
                if (approveTarget) {
                  void approveDeletionRequest(approveTarget.id);
                }
              }}
            >
              {processingId ? "Processing..." : "Approve deletion"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open && processingId === null) {
            setRejectTarget(null);
            setRejectionNote("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject deletion request?</AlertDialogTitle>
            <AlertDialogDescription>
              This keeps the account active and marks the request as rejected.
              You can optionally record an admin note.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={rejectionNote}
            onChange={(event) => setRejectionNote(event.target.value)}
            maxLength={2000}
            placeholder="Reason or admin note (optional)"
            className="min-h-24 resize-none"
          />
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={processingId !== null}
              onClick={() => {
                setRejectTarget(null);
                setRejectionNote("");
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={processingId !== null}
              onClick={() => {
                if (rejectTarget) {
                  void rejectDeletionRequest(rejectTarget.id);
                }
              }}
            >
              {processingId ? "Processing..." : "Reject request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
