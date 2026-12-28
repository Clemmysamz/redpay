import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";
import { writeActivityNotification } from "@/lib/notifications";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payment review request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Submission and valid decision are required" }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  const submissionId = typeof values.submissionId === "string" ? values.submissionId : "";
  const paymentType = values.paymentType ?? "membership";
  const decision = values.decision === "approved" || values.decision === "rejected" ? values.decision : "";
  const adminNote = typeof values.adminNote === "string" ? values.adminNote.trim() : "";
  if (!uuidPattern.test(submissionId) || !decision || (paymentType !== "membership" && paymentType !== "access-key")) {
    return NextResponse.json({ error: "Submission and valid decision are required" }, { status: 400 });
  }
  const rpcName = paymentType === "access-key"
    ? "review_access_key_payment"
    : "review_membership_payment";
  const rpcArguments = paymentType === "access-key"
    ? {
        p_payment_id: submissionId,
        p_decision: decision === "approved" ? "approve" : "reject",
        p_admin_note: adminNote,
      }
    : {
        p_submission_id: submissionId,
        p_decision: decision === "approved" ? "approve" : "reject",
        p_admin_note: adminNote,
      };
  const { data, error } = await access.supabase.rpc(rpcName, rpcArguments);
  if (error) {
    logSupabaseError(`POST /api/admin/payments/approve ${rpcName}`, error);
    const message = error.message.toLowerCase();
    const status = error.code === "PGRST202" || error.code === "42883"
      ? 503
      : message.includes("already reviewed")
        ? 409
        : message.includes("not found")
          ? 404
          : message.includes("administrator access required")
            ? 403
            : message.includes("authentication required")
              ? 401
              : message.includes("decision must")
                ? 400
                : 500;
    const diagnostic = process.env.NODE_ENV === "development"
      ? {
          detail: error.message,
          code: error.code,
          hint: error.hint,
          details: error.details,
        }
      : {};
    return NextResponse.json({
      error: status === 503
        ? `${paymentType === "access-key" ? "Access-key" : "Membership"} payment review is not configured with the expected RPC signature.`
        : status === 403
          ? "Administrator access required"
          : status === 401
            ? "Authentication required"
            : status === 400
              ? error.message
          : `Could not review this ${paymentType === "access-key" ? "access-key" : "membership"} payment`,
      ...diagnostic,
    }, { status });
  }

  const paymentTable = paymentType === "access-key" ? "access_key_payments" : "payment_submissions";
  const { data: paymentOwner, error: ownerError } = await access.supabase
    .from(paymentTable)
    .select("user_id")
    .eq("id", submissionId)
    .maybeSingle();

  if (ownerError) {
    logSupabaseError(`POST /api/admin/payments/approve ${paymentTable} notification owner`, ownerError);
  } else if (!paymentOwner?.user_id) {
    console.error(`[POST /api/admin/payments/approve] Review succeeded, but the payment owner could not be found for ${submissionId}.`);
  } else {
    const paymentLabel = paymentType === "access-key" ? "access-key" : "membership";
    const eventId = `payment:${paymentType}:${submissionId}:${decision}`;
    await writeActivityNotification({
      context: `POST /api/admin/payments/approve ${paymentType} notification`,
      userId: paymentOwner.user_id,
      title: decision === "approved" ? "Payment approved" : "Payment rejected",
      message: `Your ${paymentLabel} payment was ${decision}.`,
      notificationType: decision === "approved" ? "payment_approved" : "payment_rejected",
      data: {
        eventId,
        paymentId: submissionId,
        paymentType,
      },
      idempotencyKey: { value: eventId },
    });
  }

  return NextResponse.json({ status: decision, result: data });
}
