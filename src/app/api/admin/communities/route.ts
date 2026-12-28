import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";

const allowedRoles = new Set(["owner", "super_admin", "admin"]);
const allowedPlatforms = new Set(["whatsapp", "telegram", "facebook", "discord", "other"]);
const communityImageBucket = "community-images";
const maxCommunityImageSize = 5 * 1024 * 1024;
const allowedCommunityImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

type ServiceSupabase = NonNullable<ReturnType<typeof createServiceSupabase>>;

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

async function readBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    return Object.fromEntries((await request.formData()).entries());
  }

  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? body as Record<string, unknown>
    : null;
}

function imageValidationError(file: File) {
  if (file.size === 0) {
    return "Choose a non-empty image file.";
  }
  if (!allowedCommunityImageTypes.has(file.type)) {
    return "Choose a JPEG, PNG, or WebP image.";
  }
  if (file.size > maxCommunityImageSize) {
    return "Community images must be 5 MB or smaller.";
  }
  return null;
}

function imageExtension(contentType: string) {
  switch (contentType) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      throw new Error("Unsupported community image type.");
  }
}

async function uploadCommunityImage(
  supabase: ServiceSupabase,
  file: File,
) {
  const path = `communities/${crypto.randomUUID()}.${imageExtension(file.type)}`;
  const { error } = await supabase.storage
    .from(communityImageBucket)
    .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (error) {
    console.error("[Admin communities] Image upload failed", error);
    throw new Error("Could not upload community image.");
  }

  const { data } = supabase.storage.from(communityImageBucket).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

function communityImagePath(imageUrl: string | null) {
  if (!imageUrl) return null;
  try {
    const url = new URL(imageUrl);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl || url.origin !== new URL(supabaseUrl).origin) return null;
    const path = url.pathname;
    const prefix = `/storage/v1/object/public/${communityImageBucket}/`;
    const prefixIndex = path.indexOf(prefix);
    return prefixIndex < 0
      ? null
      : decodeURIComponent(path.slice(prefixIndex + prefix.length));
  } catch {
    return null;
  }
}

async function removeCommunityImage(supabase: ServiceSupabase, imageUrl: string | null) {
  const path = communityImagePath(imageUrl);
  if (!path) return;
  try {
    const { error } = await supabase.storage.from(communityImageBucket).remove([path]);
    if (error) console.error("[Admin communities] Image cleanup failed", error);
  } catch (error) {
    console.error("[Admin communities] Image cleanup failed", error);
  }
}

async function removeUnlinkedCommunityImage(supabase: ServiceSupabase, path: string) {
  try {
    const { error } = await supabase.storage.from(communityImageBucket).remove([path]);
    if (error) console.error("[Admin communities] Unlinked image cleanup failed", error);
  } catch (error) {
    console.error("[Admin communities] Unlinked image cleanup failed", error);
  }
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
    const body = await readBody(request);
    if (!body) {
      return errorResponse("Invalid request body.");
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const platform = body.platform ?? "other";

    if (!name) return errorResponse("Community name is required.");
    if (!validSlug(slug)) return errorResponse("Slug must contain only lowercase letters, numbers, and hyphens.");
    if (!validPlatform(platform)) return errorResponse("Invalid community platform.");

    const imageFile = body.image instanceof File ? body.image : null;
    if (imageFile) {
      const imageError = imageValidationError(imageFile);
      if (imageError) return errorResponse(imageError);
    }
    const joinUrl = validHttpsUrl(body.join_url);
    const imageUrl = imageFile ? null : validHttpsUrl(body.image_url);
    if (joinUrl === false) return errorResponse("Join link must be a valid HTTPS URL.");
    if (imageUrl === false) return errorResponse("Image URL must be a valid HTTPS URL.");

    const sortOrder = Number(body.sort_order ?? 0);
    if (!Number.isInteger(sortOrder)) return errorResponse("Sort order must be a whole number.");

    let uploadedImage: Awaited<ReturnType<typeof uploadCommunityImage>> | null = null;
    if (imageFile) {
      try {
        uploadedImage = await uploadCommunityImage(auth.supabase, imageFile);
      } catch {
        return errorResponse("Could not upload community image.", 500);
      }
    }
    const { data, error } = await auth.supabase
      .from("communities")
      .insert({
        name,
        slug,
        description: description || null,
        platform,
        join_url: joinUrl,
        image_url: uploadedImage?.url ?? imageUrl,
        is_published: body.is_published === true || body.is_published === "true",
        sort_order: sortOrder,
        created_by: auth.admin.user.id,
      })
      .select("*")
      .single();
    if (error) {
      console.error("[Admin communities POST]", error);
      if (uploadedImage) {
        await removeUnlinkedCommunityImage(auth.supabase, uploadedImage.path);
      }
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
    const body = await readBody(request);
    if (!body) {
      return errorResponse("Invalid request body.");
    }

    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return errorResponse("Community ID is required.");
    if ("slug" in body) return errorResponse("A community slug cannot be changed after creation.");

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const imageFile = body.image instanceof File ? body.image : null;
    if (imageFile) {
      const imageError = imageValidationError(imageFile);
      if (imageError) return errorResponse(imageError);
    }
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
    if ("image_url" in body && !imageFile) {
      const url = validHttpsUrl(body.image_url);
      if (url === false) return errorResponse("Image URL must be a valid HTTPS URL.");
      updates.image_url = url;
    }
    if ("is_published" in body) {
      const value = body.is_published;
      if (typeof value === "boolean") {
        updates.is_published = value;
      } else if (value === "true") {
        updates.is_published = true;
      } else if (value === "false") {
        updates.is_published = false;
      } else {
        return errorResponse("Invalid publication status.");
      }
    }
    if ("sort_order" in body) {
      const sortOrder = Number(body.sort_order);
      if (!Number.isInteger(sortOrder)) return errorResponse("Sort order must be a whole number.");
      updates.sort_order = sortOrder;
    }
    let previousImageUrl: string | null = null;
    let uploadedImage: Awaited<ReturnType<typeof uploadCommunityImage>> | null = null;
    if (imageFile) {
      const { data: existingCommunity, error: lookupError } = await auth.supabase
        .from("communities")
        .select("image_url")
        .eq("id", id)
        .maybeSingle();
      if (lookupError) {
        console.error("[Admin communities PATCH image lookup]", lookupError);
        return errorResponse("Could not load the community image.", 500);
      }
      if (!existingCommunity) return errorResponse("Community not found.", 404);
      previousImageUrl = existingCommunity.image_url;
      try {
        uploadedImage = await uploadCommunityImage(auth.supabase, imageFile);
      } catch {
        return errorResponse("Could not upload community image.", 500);
      }
      updates.image_url = uploadedImage.url;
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
      if (uploadedImage) {
        await removeUnlinkedCommunityImage(auth.supabase, uploadedImage.path);
      }
      const notFound = error.code === "PGRST116";
      return errorResponse(notFound ? "Community not found." : "Could not update community.", notFound ? 404 : 500);
    }
    if (uploadedImage) {
      await removeCommunityImage(auth.supabase, previousImageUrl);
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
      .select("id, slug, image_url")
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
    await removeCommunityImage(auth.supabase, community.image_url);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin communities DELETE]", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}
