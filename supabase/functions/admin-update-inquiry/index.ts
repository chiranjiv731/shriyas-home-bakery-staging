import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { isPlainObject, isUuid, readJsonObject } from "../_shared/validation.ts";

const ALLOWED_STATUSES = new Set([
  "new",
  "contacted",
  "quoted",
  "accepted",
  "declined",
  "converted",
]);
const ALLOWED_PROPERTIES = new Set(["id", "status", "admin_notes"]);
const DETAIL_FIELDS = "id, reference_number, customer_name, customer_phone, occasion, flavour, size_label, preferred_date, cake_message, instructions, status, admin_notes, created_at, updated_at";

function invalidRequest(message: string): Response {
  return jsonResponse({ error: { code: "invalid_update", message } }, 400, "POST");
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "POST");
  if (options) return options;
  if (request.method !== "POST") return methodNotAllowed("POST");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return authorization.response;

  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request);
  } catch {
    return invalidRequest("Provide a valid JSON update request.");
  }

  if (!isPlainObject(body) || Object.keys(body).some((key) => !ALLOWED_PROPERTIES.has(key))) {
    return invalidRequest("The update contains unsupported fields.");
  }
  if (!isUuid(body.id)) return invalidRequest("A valid inquiry ID is required.");

  const hasStatus = Object.hasOwn(body, "status");
  const hasAdminNotes = Object.hasOwn(body, "admin_notes");
  if (!hasStatus && !hasAdminNotes) return invalidRequest("Provide a status or admin_notes update.");

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (hasStatus) {
    if (typeof body.status !== "string" || !ALLOWED_STATUSES.has(body.status)) {
      return invalidRequest("Status is not supported.");
    }
    updates.status = body.status;
  }
  if (hasAdminNotes) {
    if (body.admin_notes !== null && typeof body.admin_notes !== "string") {
      return invalidRequest("admin_notes must be a string or null.");
    }
    if (typeof body.admin_notes === "string" && body.admin_notes.length > 3000) {
      return invalidRequest("admin_notes must be 3000 characters or fewer.");
    }
    updates.admin_notes = body.admin_notes;
  }

  try {
    const { data, error } = await createServiceClient()
      .from("custom_cake_inquiries")
      .update(updates)
      .eq("id", body.id)
      .select(DETAIL_FIELDS)
      .maybeSingle();

    if (error) {
      return jsonResponse({ error: { code: "inquiry_update_failed", message: "The inquiry could not be updated." } }, 500, "POST");
    }
    if (!data) {
      return jsonResponse({ error: { code: "inquiry_not_found", message: "Inquiry not found." } }, 404, "POST");
    }

    return jsonResponse({ inquiry: data }, 200, "POST");
  } catch {
    return jsonResponse({ error: { code: "inquiry_update_failed", message: "The inquiry could not be updated." } }, 500, "POST");
  }
});
