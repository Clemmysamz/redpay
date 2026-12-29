import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ withdrawalId: string }> },
) {
  const { withdrawalId } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      withdrawalId,
    )
  ) {
    return privateJson({ error: "Invalid withdrawal ID" }, 400);
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return privateJson({ error: "Supabase is not configured" }, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    if (authError) {
      logSupabaseError(
        "GET /api/me/withdrawals/[withdrawalId] auth.getUser",
        authError,
      );
    }
    return privateJson({ error: "Authentication required" }, 401);
  }

  const { data: withdrawal, error: withdrawalError } = await supabase
    .from("withdrawal_requests")
    .select(
      "id,reference:payout_reference,requested_amount:amount_ngn,fee:fee_ngn,net_payout:net_amount_ngn,status,admin_note,created_at,reviewed_at,paid_at,bank_account_id",
    )
    .eq("id", withdrawalId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (withdrawalError) {
    logSupabaseError(
      "GET /api/me/withdrawals/[withdrawalId] withdrawal_requests",
      withdrawalError,
    );
    return privateJson({ error: "Could not load this withdrawal receipt" }, 500);
  }
  if (!withdrawal) {
    return privateJson({ error: "Withdrawal not found" }, 404);
  }

  const { data: bankAccount, error: bankAccountError } = await supabase
    .from("user_bank_accounts")
    .select("bank_name,account_name,account_number")
    .eq("id", withdrawal.bank_account_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (bankAccountError) {
    logSupabaseError(
      "GET /api/me/withdrawals/[withdrawalId] user_bank_accounts",
      bankAccountError,
    );
    return privateJson({ error: "Could not load withdrawal bank details" }, 500);
  }

  return privateJson({ withdrawal, bankAccount });
}
