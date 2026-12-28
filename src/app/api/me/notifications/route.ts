import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function GET() {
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

  const { data, error } = await supabase
    .from("notifications")
    .select("id,title,message,notification_type,data,read_at,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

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

export async function PATCH() {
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
