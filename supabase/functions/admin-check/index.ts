import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";

function withMethodCors(response: Response, method: "POST"): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Methods", `${method}, OPTIONS`);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "POST");
  if (options) return options;
  if (request.method !== "POST") return methodNotAllowed("POST");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return withMethodCors(authorization.response, "POST");

  return jsonResponse({ isAdmin: true }, 200, "POST");
});
