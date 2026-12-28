


import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const limitParam = request.nextUrl.searchParams.get("limit");
  const offsetParam = request.nextUrl.searchParams.get("offset");
  const limit = limitParam === null ? 500 : Number(limitParam);
  const offset = offsetParam === null ? 0 : Number(offsetParam);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return NextResponse.json(
      { error: "A valid request page limit and offset are required" },
      { status: 400 },
    );
  }

  const { data: requests, count, error: requestError } = await access.supabase
    .from("account_deletion_requests")
    .select(
      "id,user_id,status,reason,requested_at,processed_at,processed_by,admin_note",
      { count: "exact" },
    )
    .order("requested_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (requestError) {
    logSupabaseError(
      "GET /api/admin/account-deletion-requests requests",
      requestError,
    );
    return NextResponse.json(
      { error: requestError.message },
      { status: 500 },
    );
  }

  const userIds = [
    ...new Set(
      (requests ?? [])
        .map((item) => item.user_id)
        .filter(
          (userId): userId is string =>
            typeof userId === "string" && userId.length > 0,
        ),
    ),
  ];
  let profiles: Array<{ id: string; full_name: string; username: string }> = [];

  if (userIds.length > 0) {
    const { data, error: profilesError } = await access.supabase
      .from("profiles")
      .select("id,full_name,username")
      .in("id", userIds);

    if (profilesError) {
      logSupabaseError(
        "GET /api/admin/account-deletion-requests profiles",
        profilesError,
      );
      return NextResponse.json(
        { error: profilesError.message },
        { status: 500 },
      );
    }

    profiles = data ?? [];
  }

  return NextResponse.json({
    requests: requests ?? [],
    profiles,
    total: count ?? 0,
  });
}
