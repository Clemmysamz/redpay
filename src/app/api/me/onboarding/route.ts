import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

const migrationMessage =
  "Onboarding is not configured. Apply supabase/migrations/202612280002_user_onboarding.sql.";

function isMissingSetup(error: { code?: string }) {
  return (
    error.code === "42P01" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205"
  );
}

function errorResponse(
  operation: string,
  error: { code?: string },
  message: string,
) {
  logSupabaseError(operation, error);
  return NextResponse.json(
    { error: isMissingSetup(error) ? migrationMessage : message },
    {
      status: isMissingSetup(error) ? 503 : 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function getAuthenticatedSupabase(operation: string) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      supabase: null,
      user: null,
      response: NextResponse.json(
        { error: "Supabase is not configured" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    if (error) logSupabaseError(`${operation} auth.getUser`, error);
    return {
      supabase: null,
      user: null,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  return { supabase, user, response: null };
}

export async function GET() {
  const context = await getAuthenticatedSupabase("GET /api/me/onboarding");
  if (context.response) return context.response;

  const { data, error } = await context.supabase
    .from("user_onboarding_state")
    .select("community_status,earnings_completed,completed_at")
    .eq("user_id", context.user.id)
    .maybeSingle();

  if (error) {
    return errorResponse(
      "GET /api/me/onboarding user_onboarding_state",
      error,
      "Could not load onboarding progress",
    );
  }

  return NextResponse.json(
    {
      state: {
        communityStatus: data?.community_status ?? "pending",
        earningsCompleted: data?.earnings_completed ?? false,
        completedAt: data?.completed_at ?? null,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const context = await getAuthenticatedSupabase("POST /api/me/onboarding");
  if (context.response) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid onboarding request" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid onboarding request" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const values = body as Record<string, unknown>;
  const stage = values.stage;
  const skipped = values.skipped ?? false;
  if (
    (stage !== "community" && stage !== "earnings") ||
    typeof skipped !== "boolean" ||
    (stage === "earnings" && skipped)
  ) {
    return NextResponse.json(
      { error: "Choose a valid onboarding step" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data, error } = await context.supabase.rpc(
    "complete_my_onboarding_stage",
    { p_stage: stage, p_skipped: skipped },
  );
  if (error) {
    if (error.code === "55000") {
      logSupabaseError("POST /api/me/onboarding stage order", error);
      return NextResponse.json(
        { error: "Complete or skip the community step before the earnings guide" },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (error.code === "28000") {
      logSupabaseError("POST /api/me/onboarding authentication", error);
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    return errorResponse(
      "POST /api/me/onboarding complete_my_onboarding_stage",
      error,
      "Could not save onboarding progress",
    );
  }

  return NextResponse.json(
    { state: data },
    { headers: { "Cache-Control": "no-store" } },
  );
}
