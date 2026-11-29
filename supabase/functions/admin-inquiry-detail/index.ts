import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";

const ALLOWED_PARAMETERS = new Set(["id", "reference"]);
const DETAIL_FIELDS = "id, reference_number, customer_name, customer_phone, occasion, flavour, size_label, preferred_date, cake_message, instructions, status, admin_notes, created_at, updated_at";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidRequest(): Response {
  return jsonResponse({ error: { code: "invalid_identifier", message: "Provide exactly one valid inquiry identifier." } }, 400);
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "GET");
  if (options) return options;
  if (request.method !== "GET") return methodNotAllowed("GET");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return authorization.response;

  const params = new URL(request.url).searchParams;
  for (const name of params.keys()) {
    if (!ALLOWED_PARAMETERS.has(name)) return invalidRequest();
  }

  const ids = params.getAll("id");
  const references = params.getAll("reference");
  if (ids.length + references.length !== 1) return invalidRequest();

  const id = ids[0];
  const reference = references[0];
  if (id !== undefined && !UUID_PATTERN.test(id)) return invalidRequest();
  if (reference !== undefined && (!reference.trim() || reference.length > 100 || /[\u0000-\u001F\u007F]/u.test(reference))) {
    return invalidRequest();
  }

  try {
    let query = createServiceClient()
      .from("custom_cake_inquiries")
      .select(DETAIL_FIELDS);
    query = id !== undefined
      ? query.eq("id", id)
      : query.eq("reference_number", reference!);

    const { data, error } = await query.maybeSingle();
    if (error) {
      return jsonResponse({ error: { code: "inquiry_unavailable", message: "The inquiry is temporarily unavailable." } }, 500);
    }
    if (!data) {
      return jsonResponse({ error: { code: "inquiry_not_found", message: "Inquiry not found." } }, 404);
    }

    return jsonResponse({ inquiry: data });
  } catch {
    return jsonResponse({ error: { code: "inquiry_unavailable", message: "The inquiry is temporarily unavailable." } }, 500);
  }
});
