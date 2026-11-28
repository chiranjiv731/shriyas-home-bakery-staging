function corsHeaders(method: "GET" | "POST") {
  return {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": `${method}, OPTIONS`,
  "Vary": "Origin",
  };
}

export function jsonResponse(body: unknown, status = 200, method: "GET" | "POST" = "GET"): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(method), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
export function handleOptions(request: Request, method: "GET" | "POST" = "GET"): Response | null { return request.method === "OPTIONS" ? new Response("ok", { headers: corsHeaders(method) }) : null; }
export function methodNotAllowed(method: "GET" | "POST" = "GET"): Response { return jsonResponse({ error: "Method not allowed" }, 405, method); }
