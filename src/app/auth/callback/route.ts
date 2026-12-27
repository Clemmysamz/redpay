import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

function safeNextPath(candidate: string | null, origin: string) {
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f]/.test(candidate)
  ) {
    return "/dashboard";
  }

  try {
    const url = new URL(candidate, origin);
    if (url.origin !== origin) return "/dashboard";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/dashboard";
  }
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"), origin);
  const failurePath = nextPath === "/reset-password"
    ? "/reset-password?error=reset_link_invalid"
    : "/login?error=confirmation_failed";
  const code = request.nextUrl.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL(failurePath, origin));
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.redirect(new URL(failurePath, origin));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[Auth callback] Failed to exchange authentication code", error);
    return NextResponse.redirect(new URL(failurePath, origin));
  }

  return NextResponse.redirect(new URL(nextPath, origin));
}
