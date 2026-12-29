import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503, headers: noStoreHeaders },
    );
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/notifications auth.getUser", authError);
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401, headers: noStoreHeaders },
    );
  }

  let query = supabase
    .from("notifications")
    .select("id,title,message,notification_type,data,read_at,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (new URL(request.url).searchParams.get("unreadOnly") === "1") {
    query = query.is("read_at", null);
  }

  const { data, error } = await query;

  if (error) {
    logSupabaseError("GET /api/me/notifications notifications", error);
    return NextResponse.json(
      { error: "Could not load notifications" },
      { status: 500, headers: noStoreHeaders },
    );
  }

  return NextResponse.json(
    { notifications: data ?? [] },
    { headers: noStoreHeaders },
  );
}

export async function PATCH(request: Request) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503, headers: noStoreHeaders },
    );
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("PATCH /api/me/notifications auth.getUser", authError);
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401, headers: noStoreHeaders },
    );
  }

  const hasJsonBody =
    request.headers.get("content-type")?.includes("application/json") ?? false;
  let body: unknown = null;
  if (hasJsonBody) {
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid notification update" },
        { status: 400, headers: noStoreHeaders },
      );
    }
  }
  if (hasJsonBody && (!body || typeof body !== "object" || Array.isArray(body))) {
    return NextResponse.json(
      { error: "Invalid notification update" },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (body !== null) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid notification update" },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const values = body as Record<string, unknown>;
    if ("notificationId" in values) {
      const notificationId =
        typeof values.notificationId === "string" ? values.notificationId : "";
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          notificationId,
        )
      ) {
        return NextResponse.json(
          { error: "A valid notification ID is required" },
          { status: 400, headers: noStoreHeaders },
        );
      }

      const { data, error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("id", notificationId)
        .select("id")
        .maybeSingle();

      if (error) {
        logSupabaseError("PATCH /api/me/notifications update one notification", error);
        return NextResponse.json(
          { error: "Could not mark notification as read" },
          { status: 500, headers: noStoreHeaders },
        );
      }
      if (!data) {
        return NextResponse.json(
          { error: "Notification not found" },
          { status: 404, headers: noStoreHeaders },
        );
      }

      return NextResponse.json(
        { markedRead: true },
        { headers: noStoreHeaders },
      );
    }

    if (Object.keys(values).length > 0) {
      return NextResponse.json(
        { error: "Invalid notification update" },
        { status: 400, headers: noStoreHeaders },
      );
    }
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) {
    logSupabaseError("PATCH /api/me/notifications update notifications", error);
    return NextResponse.json(
      { error: "Could not mark notifications as read" },
      { status: 500, headers: noStoreHeaders },
    );
  }

  return NextResponse.json(
    { markedRead: true },
    { headers: noStoreHeaders },
  );
}
