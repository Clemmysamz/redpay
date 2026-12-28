import { NextRequest, NextResponse } from "next/server";
import { writeActivityNotification } from "@/lib/notifications";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return privateJson({ error: access.message }, access.status);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid investment notification request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return privateJson({ error: "An investment order and decision are required" }, 400);
  }

  const values = body as Record<string, unknown>;
  const orderId = typeof values.orderId === "string" ? values.orderId : "";
  const decision = values.decision === "approve" || values.decision === "reject"
    ? values.decision
    : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId) || !decision) {
    return privateJson({ error: "A valid investment order and decision are required" }, 400);
  }

  const { data: order, error } = await access.supabase
    .from("investment_orders")
    .select("id,user_id,status,plan_name")
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    logSupabaseError("POST /api/admin/investments/orders/notification order lookup", error);
    return privateJson({ error: "Could not verify the reviewed investment order" }, 500);
  }
  if (!order) return privateJson({ error: "Investment order not found" }, 404);

  const expectedStatus = decision === "approve" ? "active" : "rejected";
  if (order.status !== expectedStatus) {
    return privateJson({ error: "The investment order does not reflect the completed decision" }, 409);
  }

  const notificationType = decision === "approve" ? "investment_approved" : "investment_rejected";
  const eventId = `investment:${orderId}:${decision}`;
  const notificationCreated = await writeActivityNotification({
    context: "POST /api/admin/investments/orders/notification review notification",
    userId: order.user_id,
    title: decision === "approve" ? "Investment request approved" : "Investment request rejected",
    message: decision === "approve"
      ? `Your investment order for ${order.plan_name} has been approved.`
      : `Your investment order for ${order.plan_name} was rejected.`,
    notificationType,
    data: { eventId, investmentOrderId: orderId, status: order.status },
    idempotencyKey: { value: eventId },
  });

  return privateJson({ notificationCreated });
}
