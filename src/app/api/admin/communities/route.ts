import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";

const allowedRoles = new Set(["owner", "super_admin", "admin"]);
const allowedPlatforms = new Set(["whatsapp", "telegram", "facebook", "discord", "other"]);

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

async function authorize() {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: errorResponse("Administrator login required.", 401) };
  if (!allowedRoles.has(admin.role)) {
    return { error: errorResponse("You are not allowed to manage communities.", 403) };
  }

  const supabase = createServiceSupabase();
  if (!supabase) return { error: errorResponse("Database service is not configured.", 500) };
  return { admin, supabase };
}

function validHttpsUrl(value: unknown): string | null | false {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return false;
    return url.toString();
  } catch {
    return false;
  }
}

function validSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9-]{1,64}$/.test(value);
}

function validPlatform(value: unknown): value is string {
  return typeof value === "string" && allowedPlatforms.has(value);
}

export async function GET() {
  try {
    const auth = await authorize();
    if ("error" in auth) return auth.error;
    const { data, error } = await auth.supabase
      .from("communities")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) {
      console.error("[Admin communities GET]", error);
      return errorResponse("Could not load communities.", 500);
    }
    return NextResponse.json({ success: true, communities: data ?? [] });
  } catch (error) {
    console.error("[Admin communities GET]", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorize();
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("Invalid request body.");
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const platform = body.platform ?? "other";

    if (!name) return errorResponse("Community name is required.");
    if (!validSlug(slug)) return errorResponse("Slug must contain only lowercase letters, numbers, and hyphens.");
    if (!validPlatform(platform)) return errorResponse("Invalid community platform.");

    const joinUrl = validHttpsUrl(body.join_url);
    const imageUrl = validHttpsUrl(body.image_url);
    if (joinUrl === false) return errorResponse("Join link must be a valid HTTPS URL.");
    if (imageUrl === false) return errorResponse("Image URL must be a valid HTTPS URL.");

    const sortOrder = Number(body.sort_order ?? 0);
    if (!Number.isInteger(sortOrder)) return errorResponse("Sort order must be a whole number.");

    const { data, error } = await auth.supabase
      .from("communities")
      .insert({
        name,
        slug,
        description: description || null,
        platform,
        join_url: joinUrl,
        image_url: imageUrl,
        is_published: body.is_published === true,
        sort_order: sortOrder,
        created_by: auth.admin.user.id,
      })
      .select("*")
      .single();
    if (error) {
      console.error("[Admin communities POST]", error);
      if (error.code === "23505") return errorResponse("A community with this slug already exists.");
      return errorResponse("Could not create community.", 500);
    }
    return NextResponse.json({ success: true, community: data });
  } catch (error) {
    console.error("[Admin communities POST]", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authorize();
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("Invalid request body.");
    }

    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return errorResponse("Community ID is required.");
    if ("slug" in body) return errorResponse("A community slug cannot be changed after creation.");

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim()) return errorResponse("Community name is required.");
      updates.name = body.name.trim();
    }
    if ("description" in body) {
      updates.description = typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : null;
    }
    if ("platform" in body) {
      if (!validPlatform(body.platform)) return errorResponse("Invalid community platform.");
      updates.platform = body.platform;
    }
    if ("join_url" in body) {
      const url = validHttpsUrl(body.join_url);
      if (url === false) return errorResponse("Join link must be a valid HTTPS URL.");
      updates.join_url = url;
    }
    if ("image_url" in body) {
      const url = validHttpsUrl(body.image_url);
      if (url === false) return errorResponse("Image URL must be a valid HTTPS URL.");
      updates.image_url = url;
    }
    if ("is_published" in body) {
      if (typeof body.is_published !== "boolean") return errorResponse("Invalid publication status.");
      updates.is_published = body.is_published;
    }
    if ("sort_order" in body) {
      const sortOrder = Number(body.sort_order);
      if (!Number.isInteger(sortOrder)) return errorResponse("Sort order must be a whole number.");
      updates.sort_order = sortOrder;
    }
    if (Object.keys(updates).length === 1) return errorResponse("No community changes were provided.");

    const { data, error } = await auth.supabase
      .from("communities")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      console.error("[Admin communities PATCH]", error);
      const notFound = error.code === "PGRST116";
      return errorResponse(notFound ? "Community not found." : "Could not update community.", notFound ? 404 : 500);
    }
    return NextResponse.json({ success: true, community: data });
  } catch (error) {
    console.error("[Admin communities PATCH]", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorize();
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) return errorResponse("Community ID is required.");

    const { data: community, error: findError } = await auth.supabase
      .from("communities")
      .select("id, slug")
      .eq("id", id)
      .maybeSingle();
    if (findError) {
      console.error("[Admin communities DELETE lookup]", findError);
      return errorResponse("Could not find community.", 500);
    }
    if (!community) return errorResponse("Community not found.", 404);

    const { error: followsError } = await auth.supabase
      .from("user_community_follows")
      .delete()
      .eq("community_slug", community.slug);
    if (followsError) {
      console.error("[Admin communities DELETE follows]", followsError);
      return errorResponse("Could not remove community follows.", 500);
    }

    const { error: deleteError } = await auth.supabase
      .from("communities")
      .delete()
      .eq("id", id);
    if (deleteError) {
      console.error("[Admin communities DELETE]", deleteError);
      return errorResponse("Could not delete community.", 500);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin communities DELETE]", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}
