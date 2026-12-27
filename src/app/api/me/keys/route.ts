import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/keys auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data, error } = await supabase
    .from("access_keys")
    .select("id,code,status,valid_until,created_at,product_id,uses_total,uses_remaining")
    .eq("user_id", user.id)
    .eq("status", "active")
    .gt("uses_remaining", 0)
    .or(`valid_until.is.null,valid_until.gt.${new Date().toISOString()}`)
    .order("created_at", { ascending: false });
  if (error) {
    logSupabaseError("GET /api/me/keys access_keys", error);
    return NextResponse.json({ error: "Could not load your assigned keys" }, { status: 500 });
  }
  const keys = data ?? [];
  const productIds = [...new Set(keys.map((key) => key.product_id).filter(Boolean))];
  const { data: products, error: productsError } = productIds.length
    ? await supabase
        .from("access_products")
        .select("id,name")
        .in("id", productIds)
    : { data: [], error: null };
  if (productsError) {
    logSupabaseError("GET /api/me/keys access_products", productsError);
    return NextResponse.json({ error: "Could not load key product names" }, { status: 500 });
  }
  const productNames = new Map((products ?? []).map((product) => [product.id, product.name]));
  const visibleKeys = keys.map((key) => ({
    ...key,
    product_name: productNames.get(key.product_id) ?? "Access key",
  }));
  return NextResponse.json(
    { keys: visibleKeys },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
