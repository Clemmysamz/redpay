"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getNotificationDestination,
  getNotificationOutcome,
} from "@/lib/notification-actions";
import { toast } from "sonner";

type Notification = {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

function getNotificationReference(notification: Notification | null) {
  if (!notification) return null;
  const data = notification.data;
  const candidates = [
    data.reference,
    data.paymentReference,
    data.payment_reference,
    data.paymentId,
    data.investmentOrderId,
    data.withdrawalId,
    data.completionId,
    data.requestId,
  ];
  return candidates.find(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  ) ?? null;
}

export default function ApprovalNotificationModal() {
  const router = useRouter();
  const [pending, setPending] = useState<Notification[]>([]);
  const [busy, setBusy] = useState(false);
  const handledIds = useRef(new Set<string>());
  const active = pending[0] ?? null;
  const destination = active
    ? getNotificationDestination(active.notification_type, active.data)
    : null;
  const outcome = active
    ? getNotificationOutcome(active.notification_type, active.data)
    : null;
  const actionDestination =
    destination ??
    (outcome
      ? { href: "/notifications", subject: "request" }
      : null);
  const reference = getNotificationReference(active);

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch("/api/me/notifications?unreadOnly=1", {
        cache: "no-store",
      });
      if (response.status === 401) return;
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load approval notifications");
      }

      const notifications: Notification[] = Array.isArray(body.notifications)
        ? body.notifications
        : [];
      const actionable = notifications.filter(
        (notification) =>
          !notification.read_at &&
          !handledIds.current.has(notification.id) &&
          getNotificationOutcome(
            notification.notification_type,
            notification.data,
          ) !== null,
      );

      setPending((current) => {
        const knownIds = new Set(current.map((notification) => notification.id));
        return [...current, ...actionable.filter(({ id }) => !knownIds.has(id))]
          .sort(
            (left, right) =>
              new Date(left.created_at).getTime() -
              new Date(right.created_at).getTime(),
          );
      });
    } catch (error) {
      console.error("[Approval notifications] Failed to load notifications", error);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), 5_000);
    const refresh = () => {
      if (document.visibilityState === "visible") void loadNotifications();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadNotifications]);

  async function markCurrentRead() {
    if (!active || busy) return false;
    setBusy(true);
    try {
      const response = await fetch("/api/me/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: active.id }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not update this notification");
      }
      handledIds.current.add(active.id);
      setPending((current) =>
        current.filter((notification) => notification.id !== active.id),
      );
      return true;
    } catch (error) {
      console.error("[Approval notifications] Failed to mark notification as read", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update this notification",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function openDestination() {
    if (!actionDestination) return;
    if (await markCurrentRead()) router.push(actionDestination.href);
  }

  const subject = actionDestination?.subject ?? "request";
  const subjectLabel = subject.charAt(0).toUpperCase() + subject.slice(1);
  const modalTitle =
    outcome === "successful"
      ? "Withdrawal successful"
      : outcome === "rejected" &&
          active &&
          !active.title.toLowerCase().includes("reject")
        ? `${subjectLabel} rejected`
        : outcome === "approved" &&
            active &&
            !active.title.toLowerCase().includes("approv")
          ? `${subjectLabel} approved`
          : active?.title ?? "Transaction update";

  const outcomeMessage =
    outcome === "approved"
      ? `Your ${subject} has been approved.`
      : outcome === "rejected"
        ? `Your ${subject} was rejected.`
        : outcome === "successful"
          ? "Your withdrawal was successful."
          : "";

  return (
    <Dialog
      open={Boolean(active)}
      onOpenChange={(open) => {
        if (!open && active && !busy) void markCurrentRead();
      }}
    >
      <DialogContent className="border-[#1E4A7A] bg-[#04142E] text-white sm:max-w-md">
        <DialogHeader>
          <div
            className={`mb-2 grid size-11 place-items-center rounded-full ${
              outcome === "rejected"
                ? "bg-red-400/10 text-red-300"
                : "bg-[#14E5A5]/10 text-[#14E5A5]"
            }`}
          >
            {outcome === "rejected" ? (
              <CircleX size={20} />
            ) : (
              <CheckCircle2 size={21} />
            )}
          </div>
          <DialogTitle className="text-xl font-black">
            {modalTitle}
          </DialogTitle>
          <DialogDescription className="text-slate-300">
            {active?.message || outcomeMessage}
          </DialogDescription>
          {reference && (
            <p className="text-sm text-slate-400">
              <span className="font-bold text-slate-300">Reference: </span>
              <span className="break-all font-mono">{reference}</span>
            </p>
          )}
        </DialogHeader>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => void markCurrentRead()}
            disabled={busy}
            className="border-[#1E4A7A] bg-transparent text-slate-200 hover:bg-white/5 hover:text-white"
          >
            Dismiss
          </Button>
          <Button
            type="button"
            onClick={() => void openDestination()}
            disabled={busy || !actionDestination}
            className="bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
          >
            {actionDestination
              ? `View ${actionDestination.subject}`
              : "Open update"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
