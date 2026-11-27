import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createPublicClient } from "../_shared/supabase.ts";
Deno.serve(async (request: Request) => {
  const preflight = handleOptions(request); if (preflight) return preflight;
  if (request.method !== "GET") return methodNotAllowed();
  try {
    const { data, error } = await createPublicClient().from("products")
      .select("id, slug, name, category, description, price, unit_label, image_url, image_alt, badge, sort_order, is_available")
      .eq("is_available", true).order("sort_order", { ascending: true }).order("name", { ascending: true });
    if (error) return jsonResponse({ error: "Catalog is temporarily unavailable" }, 503);
    return jsonResponse({ products: data ?? [] });
  } catch { return jsonResponse({ error: "Catalog is temporarily unavailable" }, 503); }
});
