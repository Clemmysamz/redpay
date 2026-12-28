import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function isMissingTable(error: { code?: string }) {
  return error.code === "42P01" || error.code === "PGRST205";
}

function databaseError(
  operation: string,
  error: { code?: string },
  message: string,
) {
  logSupabaseError(operation, error);
  if (isMissingTable(error)) {
    return NextResponse.json(
      {
        error:
          "Communities are not configured. Apply migrations 202612280001_communities.sql and 202612270005_user_community_follows.sql.",
      },
      { status: 503 },
    );
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

async function getAuthenticatedSupabase(
  operation: string,
) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      supabase: null,
      response: NextResponse.json(
        { error: "Supabase is not configured" },
        { status: 503 },
      ),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError(`${operation} auth.getUser`, authError);
    return {
      supabase: null,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      ),
    };
  }

  return { supabase, user, response: null };
}

export async function GET() {
  const context = await getAuthenticatedSupabase("GET /api/me/communities");
  if (context.response) return context.response;

  const { data: communities, error: communitiesError } = await context.supabase
    .from("communities")
    .select("id,slug,name,description,platform,join_url,image_url,is_published,sort_order")
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (communitiesError) {
    return databaseError(
      "GET /api/me/communities communities",
      communitiesError,
      "Could not load communities",
    );
  }

  const { data: follows, error } = await context.supabase
    .from("user_community_follows")
    .select("community_slug,created_at")
    .eq("user_id", context.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return databaseError(
      "GET /api/me/communities user_community_follows",
      error,
      "Could not load followed communities",
    );
  }

  return NextResponse.json(
    { communities: communities ?? [], follows: follows ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const context = await getAuthenticatedSupabase("POST /api/me/communities");
  if (context.response) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid community follow request" },
      { status: 400 },
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid community follow request" },
      { status: 400 },
    );
  }

  const values = body as Record<string, unknown>;
  const communitySlug = values.communitySlug;
  const following = values.following;
  if (typeof communitySlug !== "string" || typeof following !== "boolean") {
    return NextResponse.json(
      { error: "Choose a valid community and follow action" },
      { status: 400 },
    );
  }

  const { data: community, error: communityError } = await context.supabase
    .from("communities")
    .select("slug")
    .eq("slug", communitySlug)
    .eq("is_published", true)
    .maybeSingle();

  if (communityError) {
    return databaseError(
      "POST /api/me/communities communities",
      communityError,
      "Could not validate community",
    );
  }
  if (!community) {
    return NextResponse.json(
      { error: "Choose a valid community and follow action" },
      { status: 400 },
    );
  }

  const query = following
    ? context.supabase.from("user_community_follows").upsert(
        {
          user_id: context.user.id,
          community_slug: communitySlug,
        },
        { onConflict: "user_id,community_slug", ignoreDuplicates: true },
      )
    : context.supabase
        .from("user_community_follows")
        .delete()
        .eq("user_id", context.user.id)
        .eq("community_slug", communitySlug);
  const { error } = await query;

  if (error) {
    return databaseError(
      "POST /api/me/communities user_community_follows",
      error,
      "Could not update community follow",
    );
  }

  return NextResponse.json({ communitySlug, following });
}
