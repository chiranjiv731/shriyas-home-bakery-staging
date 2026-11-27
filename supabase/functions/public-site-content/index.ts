import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createPublicClient } from "../_shared/supabase.ts";
Deno.serve(async (request: Request) => {
  const preflight = handleOptions(request); if (preflight) return preflight;
  if (request.method !== "GET") return methodNotAllowed();
  try {
    const { data, error } = await createPublicClient().from("site_content")
      .select("key, value").eq("is_public", true).order("key", { ascending: true });
    if (error) return jsonResponse({ error: "Website content is temporarily unavailable" }, 503);
    return jsonResponse({ content: data ?? [] });
  } catch { return jsonResponse({ error: "Website content is temporarily unavailable" }, 503); }
});
