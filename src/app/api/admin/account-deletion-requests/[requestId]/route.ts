import { NextRequest, NextResponse } from "next/server";
import { getAdminApiAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";
import { writeActivityNotification } from "@/lib/notifications";

type RouteContext = {
  params: Promise<{ requestId: string }>;
};

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

function isUserNotFound(error: { status?: number; message?: string } | null) {
  if (!error) return false;

  return (
    error.status === 404 ||
    error.message?.toLowerCase().includes("user not found") === true
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return errorResponse(access.message, access.status);
  }

  const { requestId } = await context.params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      requestId,
    )
  ) {
    return errorResponse("Invalid deletion request ID.", 400);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body.action !== "string") {
    return errorResponse("A valid action is required.", 400);
  }

  const action = body.action;
  if (action !== "approve" && action !== "reject") {
    return errorResponse("Action must be approve or reject.", 400);
  }

  const adminId = access.user.id;
  const service = access.service;

  const { data: deletionRequest, error: requestError } = await service
    .from("account_deletion_requests")
    .select("id,user_id,status")
    .eq("id", requestId)
    .maybeSingle();

  if (requestError) {
    logSupabaseError(
      "POST account-deletion-requests load request",
      requestError,
    );
    return errorResponse("Could not load the deletion request.", 500);
  }

  if (!deletionRequest) {
    return errorResponse("Deletion request not found.", 404);
  }

  if (action === "reject") {
    const note =
      typeof body.adminNote === "string"
        ? body.adminNote.trim().slice(0, 2000)
        : "";

    const { data, error } = await service.rpc("reject_account_deletion", {
      p_request_id: requestId,
      p_admin_id: adminId,
      p_admin_note: note || null,
    });

    if (error) {
      logSupabaseError("POST account-deletion-requests reject", error);
      return errorResponse(error.message || "Could not reject this request.", 409);
    }

    const eventId = `account-deletion:${requestId}:rejected`;
    await writeActivityNotification({
      context: "POST account-deletion-requests rejection notification",
      userId: deletionRequest.user_id,
      title: "Account deletion request rejected",
      message: typeof body.adminNote === "string" && body.adminNote.trim()
        ? `Your account deletion request was rejected. Reason: ${body.adminNote.trim().slice(0, 2000)}`
        : "Your account deletion request was rejected.",
      notificationType: "request_rejected",
      data: { eventId, requestId, requestType: "account_deletion" },
      idempotencyKey: { value: eventId },
    });

    return NextResponse.json({
      success: true,
      action: "rejected",
      result: data,
    });
  }

  if (deletionRequest.status === "completed") {
    return NextResponse.json({
      success: true,
      action: "completed",
      message: "This account deletion has already been completed.",
    });
  }

  if (!["pending", "processing"].includes(deletionRequest.status)) {
    return errorResponse(
      "Only pending or processing requests can be approved.",
      409,
    );
  }

  const userId = deletionRequest.user_id;
  if (!userId) {
    return errorResponse(
      "This deletion request has no associated user account.",
      409,
    );
  }

  if (userId === adminId) {
    return errorResponse(
      "You cannot approve deletion of your own administrator account.",
      403,
    );
  }

  const { data: authData, error: authLookupError } =
    await service.auth.admin.getUserById(userId);

  const userAlreadyDeleted =
    !authData?.user && isUserNotFound(authLookupError);

  if (authLookupError && !userAlreadyDeleted) {
    logSupabaseError(
      "POST account-deletion-requests Auth lookup",
      authLookupError,
    );
    return errorResponse(
      "Could not verify the user's authentication account. Try again.",
      502,
    );
  }

  if (!authData?.user && !userAlreadyDeleted) {
    return errorResponse(
      "The user's authentication account could not be verified.",
      502,
    );
  }

  if (userAlreadyDeleted) {
    if (deletionRequest.status !== "processing") {
      return errorResponse(
        "The account is already missing, but this request was not prepared for deletion. Manual review is required.",
        409,
      );
    }

    const { data, error } = await service.rpc("finish_account_deletion", {
      p_request_id: requestId,
      p_admin_id: adminId,
    });

    if (error) {
      logSupabaseError(
        "POST account-deletion-requests recover finalisation",
        error,
      );
      return errorResponse(
        "The account is deleted, but the request could not be finalised. Retry approval.",
        500,
      );
    }

    return NextResponse.json({
      success: true,
      action: "completed",
      recovered: true,
      result: data,
    });
  }

  const { error: prepareError } = await service.rpc(
    "prepare_account_deletion_archive",
    {
      p_request_id: requestId,
      p_admin_id: adminId,
    },
  );

  if (prepareError) {
    logSupabaseError(
      "POST account-deletion-requests prepare archive",
      prepareError,
    );
    return errorResponse(
      prepareError.message ||
        "Could not prepare the account deletion. Check outstanding operations.",
      409,
    );
  }

  const { error: anonymiseError } = await service.rpc(
    "anonymize_account_deletion_archive",
    {
      p_request_id: requestId,
      p_original_user_id: userId,
    },
  );

  if (anonymiseError) {
    logSupabaseError(
      "POST account-deletion-requests anonymise archive",
      anonymiseError,
    );
    return errorResponse(
      "The archive could not be anonymised. The account has NOT been deleted. The request remains available for retry.",
      500,
    );
  }

  const { error: deleteError } =
    await service.auth.admin.deleteUser(userId);

  if (deleteError && !isUserNotFound(deleteError)) {
    logSupabaseError(
      "POST account-deletion-requests delete Auth user",
      deleteError,
    );
    return errorResponse(
      "Supabase could not delete the account. The request remains in processing and can be retried.",
      502,
    );
  }

  const { data: verifyData, error: verifyError } =
    await service.auth.admin.getUserById(userId);

  if (verifyData?.user || (verifyError && !isUserNotFound(verifyError))) {
    if (verifyError) {
      logSupabaseError(
        "POST account-deletion-requests verify deletion",
        verifyError,
      );
    }
    return errorResponse(
      "Account deletion could not be verified. The request remains in processing.",
      502,
    );
  }

  const { data: finishData, error: finishError } =
    await service.rpc("finish_account_deletion", {
      p_request_id: requestId,
      p_admin_id: adminId,
    });

  if (finishError) {
    logSupabaseError(
      "POST account-deletion-requests finish",
      finishError,
    );
    return errorResponse(
      "The account was deleted, but the request could not be marked completed. Retry approval to finish it.",
      500,
    );
  }

  return NextResponse.json({
    success: true,
    action: "completed",
    message: "The account was permanently deleted.",
    result: finishData,
  });
}
