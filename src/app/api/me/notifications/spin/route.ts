import { NextRequest, NextResponse } from "next/server";
import { writeActivityNotification } from "@/lib/notifications";
import { logSupabaseError } from "@/lib/supabase/logging";
import { createServerSupabase } from "@/lib/supabase/server";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return privateJson({ error: "Supabase is not configured" }, 503);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("POST /api/me/notifications/spin auth.getUser", authError);
    return privateJson({ error: "Authentication required" }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid spin notification request" }, 400);
  }

  const requestToken =
    body && typeof body === "object" && !Array.isArray(body) &&
    typeof (body as Record<string, unknown>).requestToken === "string"
      ? ((body as Record<string, unknown>).requestToken as string)
      : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestToken)) {
    return privateJson({ error: "A valid spin request token is required" }, 400);
  }

  const { data: spin, error: spinError } = await supabase
    .from("spin_history")
    .select("id,user_id,request_token,option_id,outcome_label,outcome_type,cash_amount_ngn,extra_spins")
    .eq("user_id", user.id)
    .eq("request_token", requestToken)
    .maybeSingle();
  if (spinError) {
    logSupabaseError("POST /api/me/notifications/spin spin_history", spinError);
    return privateJson({ error: "Could not verify the completed spin" }, 500);
  }
  if (!spin) return privateJson({ error: "Completed spin was not found" }, 404);

  const cashAmount = Number(spin.cash_amount_ngn);
  const cashText = Number.isFinite(cashAmount)
    ? new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(cashAmount)
    : "a cash prize";
  const message = spin.outcome_type === "cash"
    ? `You won ${cashText} from Spin & Win.`
    : spin.outcome_type === "extra_spins"
      ? `You received ${spin.extra_spins} bonus ${spin.extra_spins === 1 ? "spin" : "spins"}.`
      : "You did not win a prize this time.";
  const eventId = `spin:${spin.id}`;

  const notificationCreated = await writeActivityNotification({
    context: "POST /api/me/notifications/spin result notification",
    userId: user.id,
    title: "Spin & Win result",
    message,
    notificationType: "spin",
    data: {
      eventId,
      spinId: spin.id,
      optionId: spin.option_id,
      outcomeType: spin.outcome_type,
      outcomeLabel: spin.outcome_label,
      cashAmount: Number.isFinite(cashAmount) ? cashAmount : null,
      extraSpins: spin.extra_spins,
    },
    idempotencyKey: { value: eventId },
  });

  return privateJson({ notificationCreated });
}
