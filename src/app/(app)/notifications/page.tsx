"use client";

import { useCallback, useEffect, useState } from "react";
import type { MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  CreditCard,
  Gift,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { getNotificationDestination } from "@/lib/notification-actions";

type Notification = {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

function iconForType(type: string) {
  if (type === "payment" || type.startsWith("payment") || type === "withdrawal" || type.startsWith("investment_")) return CreditCard;
  if (type === "task" || type === "task_completed" || type === "membership" || type === "reward" || type === "spin") return Gift;
  return ShieldCheck;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString();
}

export default function NotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingRead, setMarkingRead] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/me/notifications", {
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load notifications");
      }
      setNotifications(
        Array.isArray(body.notifications) ? body.notifications : [],
      );
    } catch (loadError: unknown) {
      console.error(
        "[Notifications] Failed to load Supabase notifications",
        loadError,
      );
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load notifications",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadNotifications(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadNotifications]);

  async function markRead() {
    setMarkingRead(true);

    try {
      const response = await fetch("/api/me/notifications", {
        method: "PATCH",
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not mark notifications as read");
      }

      const readAt = new Date().toISOString();
      setNotifications((items) =>
        items.map((item) => ({
          ...item,
          read_at: item.read_at ?? readAt,
        })),
      );
      toast.success("All notifications marked as read");
    } catch (updateError: unknown) {
      console.error(
        "[Notifications] Failed to update Supabase notifications",
        updateError,
      );
      toast.error(
        updateError instanceof Error
          ? updateError.message
          : "Could not mark notifications as read",
      );
    } finally {
      setMarkingRead(false);
    }
  }

  async function openNotification(
    event: MouseEvent<HTMLAnchorElement>,
    notification: Notification,
    href: string,
  ) {
    event.preventDefault();
    try {
      if (!notification.read_at) {
        const response = await fetch("/api/me/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId: notification.id }),
        });
        const body = await response.json();
        if (!response.ok) {
          throw new Error(body.error ?? "Could not update this notification");
        }
        setNotifications((items) =>
          items.map((item) =>
            item.id === notification.id
              ? { ...item, read_at: new Date().toISOString() }
              : item,
          ),
        );
      }
      router.push(href);
    } catch (updateError: unknown) {
      console.error("[Notifications] Failed to open notification", updateError);
      toast.error(
        updateError instanceof Error
          ? updateError.message
          : "Could not open this notification",
      );
    }
  }

  const unreadCount = notifications.filter((item) => !item.read_at).length;

  return (
    <div className="space-y-5">
      <section className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
            Inbox
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
              : "You're all caught up."}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void loadNotifications()}
            disabled={loading}
            aria-label="Refresh notifications"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-[#0E234A] hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
          </button>
          <button
            type="button"
            onClick={() => void markRead()}
            disabled={loading || unreadCount === 0 || markingRead}
            className="text-xs font-black text-[#14E5A5] disabled:text-slate-500"
          >
            {markingRead ? "Updating..." : "Mark all read"}
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200"
        >
          {error}
          <button
            type="button"
            onClick={() => void loadNotifications()}
            disabled={loading}
            className="ml-2 underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      <section
        aria-label="Notification list"
        className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90"
      >
        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-slate-400">
            <RefreshCw size={18} className="animate-spin" aria-hidden="true" />
            Loading notifications...
          </div>
        ) : notifications.length > 0 ? (
          notifications.map((item) => {
            const Icon = iconForType(item.notification_type);
            const destination = getNotificationDestination(
              item.notification_type,
              item.data,
            );

            return (
              <article
                key={item.id}
                className={`flex gap-3 border-b border-[#1E4A7A]/50 p-4 last:border-0 ${
                  !item.read_at ? "bg-[#14E5A5]/[0.04]" : ""
                }`}
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#14E5A5]/10 text-[#14E5A5]">
                  <Icon size={18} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-white">{item.title}</p>
                  {item.message && (
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                      {item.message}
                    </p>
                  )}
                  <time
                    dateTime={item.created_at}
                    className="mt-1 block text-xs text-slate-500"
                  >
                    {formatDate(item.created_at)}
                  </time>
                  {destination && (
                    <Link
                      href={destination.href}
                      onClick={(event) =>
                        void openNotification(event, item, destination.href)
                      }
                      className="mt-2 inline-flex items-center gap-1 text-xs font-black text-[#14E5A5] hover:underline"
                    >
                      Check {destination.subject}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>
                {!item.read_at && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#14E5A5]">
                    <span className="sr-only">Unread notification</span>
                  </span>
                )}
              </article>
            );
          })
        ) : error ? (
          <p className="p-10 text-center text-sm text-slate-400">
            Notifications could not be loaded.
          </p>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#0E234A] text-slate-400">
              <Bell size={24} aria-hidden="true" />
            </div>
            <h2 className="font-bold text-white">No notifications yet</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-400">
              Important updates about your account, earnings, payments, and
              withdrawals will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
