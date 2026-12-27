export function authCallbackUrl(next: "/dashboard" | "/reset-password") {
  const url = new URL("/auth/callback", window.location.origin);
  url.searchParams.set("next", next);
  return url.toString();
}
