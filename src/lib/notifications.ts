import { createServiceSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

type NotificationKey = {
  value: string;
};

type ActivityNotification = {
  context: string;
  userId: string;
  title: string;
  message: string;
  notificationType: string;
  data: Record<string, unknown>;
  idempotencyKey?: NotificationKey;
};

export async function writeActivityNotification({
  context,
  userId,
  title,
  message,
  notificationType,
  data,
  idempotencyKey,
}: ActivityNotification): Promise<boolean> {
  const service = createServiceSupabase();
  if (!service) {
    console.error(`[Notifications] ${context}: service Supabase is not configured; notification was not written.`);
    return false;
  }

  try {
    if (idempotencyKey) {
      const { data: existing, error: lookupError } = await service
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .eq("notification_type", notificationType)
        .filter("data->>eventId", "eq", idempotencyKey.value)
        .maybeSingle();

      if (lookupError) {
        logSupabaseError(`${context} notification idempotency lookup`, lookupError);
      } else if (existing) {
        return true;
      }
    }

    const { error } = await service.from("notifications").insert({
      user_id: userId,
      title,
      message,
      notification_type: notificationType,
      data,
    });

    if (error) {
      logSupabaseError(context, error);
      return false;
    }

    return true;
  } catch (error) {
    console.error(`[Notifications] ${context}: notification write failed after the activity succeeded.`, error);
    return false;
  }
}
