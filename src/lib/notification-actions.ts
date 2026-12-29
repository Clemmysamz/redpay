export type NotificationDestination = {
  href: string;
  label: string;
  subject: string;
};

export function getNotificationDestination(
  notificationType: string,
  data: Record<string, unknown> | null | undefined,
): NotificationDestination | null {
  const payload = data && typeof data === "object" ? data : {};

  if (
    notificationType === "payment_approved" ||
    notificationType === "payment_rejected"
  ) {
    if (payload.paymentType === "access-key") {
      return { href: "/keys", label: "View keys", subject: "key payment" };
    }
    return payload.paymentType === "membership"
      ? {
          href: "/upgrade",
          label: "View membership",
          subject: "membership payment",
        }
      : {
          href: "/notifications",
          label: "View payment",
          subject: "payment",
        };
  }

  if (
    notificationType === "request_approved" ||
    notificationType === "request_rejected"
  ) {
    return payload.requestType === "account_deletion"
      ? {
          href: "/profile",
          label: "View request",
          subject: "account deletion request",
        }
      : {
          href: "/notifications",
          label: "View request",
          subject: "request",
        };
  }

  if (
    notificationType === "investment_approved" ||
    notificationType === "investment_rejected"
  ) {
    return {
      href: "/investments",
      label: "View investments",
      subject: "investment plan",
    };
  }

  if (notificationType === "task_completed") {
    return { href: "/tasks", label: "View tasks", subject: "task submission" };
  }

  if (notificationType === "withdrawal") {
    const withdrawalId = payload.withdrawalId;
    if (typeof withdrawalId !== "string") return null;
    return {
      href: `/withdraw/receipt/${encodeURIComponent(withdrawalId)}`,
      label: "View withdrawal",
      subject: "withdrawal",
    };
  }

  if (
    notificationType.endsWith("_approved") ||
    notificationType.endsWith("_rejected")
  ) {
    return {
      href: "/notifications",
      label: "View notification",
      subject: "request",
    };
  }

  return null;
}

export function getNotificationOutcome(
  notificationType: string,
  data: Record<string, unknown> | null | undefined,
): "approved" | "rejected" | "successful" | null {
  const payload = data && typeof data === "object" ? data : {};

  if (
    notificationType === "payment_approved" ||
    notificationType === "investment_approved"
  ) {
    return "approved";
  }
  if (
    notificationType === "payment_rejected" ||
    notificationType === "investment_rejected"
  ) {
    return "rejected";
  }

  if (notificationType === "task_completed") {
    return payload.decision === "approved" || payload.decision === "rejected"
      ? payload.decision
      : null;
  }

  if (notificationType === "withdrawal") {
    if (payload.status === "approved") return "approved";
    if (payload.status === "rejected") return "rejected";
    if (payload.status === "paid") return "successful";
  }

  if (notificationType.endsWith("_approved")) return "approved";
  if (notificationType.endsWith("_rejected")) return "rejected";

  return null;
}
