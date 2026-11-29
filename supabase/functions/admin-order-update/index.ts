import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { isUuid, readJsonObject } from "../_shared/validation.ts";

const ORDER_STATUSES = new Set([
  "new",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
]);
const PAYMENT_STATUSES = new Set(["pending", "paid", "failed", "refunded"]);
const FULFILMENT_VALUES = new Set(["home_delivery", "self_pickup"]);
const REQUEST_BODY_TIMEOUT_MS = 10_000;
const QUERY_TIMEOUT_MS = 8_000;

type UpdateRequest =
  | { order_id: string; expected_updated_at: string; action: "order_status"; value: string }
  | { order_id: string; expected_updated_at: string; action: "payment_status"; value: string }
  | { order_id: string; expected_updated_at: string; action: "admin_notes"; value: string | null };

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function withMethodCors(response: Response, method: "POST"): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Methods", `${method}, OPTIONS`);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function invalidRequest(status = 400): Response {
  return jsonResponse({ error: { code: "invalid_request", message: "Please check the order update and try again." } }, status, "POST");
}

function safeConflict(code = "stale_order"): Response {
  return jsonResponse({
    error: {
      code,
      message: code === "invalid_transition"
        ? "This order cannot be changed to that status."
        : "This order changed after you opened it. Reload it before trying again.",
    },
  }, 409, "POST");
}

function validateRequest(body: Record<string, unknown>): UpdateRequest | null {
  const allowedKeys = new Set(["order_id", "expected_updated_at", "action", "value"]);
  if (Object.keys(body).length !== allowedKeys.size || Object.keys(body).some(key => !allowedKeys.has(key)) ||
    !Object.hasOwn(body, "value") || !isUuid(body.order_id) || !isIsoTimestamp(body.expected_updated_at)) return null;

  if (body.action === "order_status" && typeof body.value === "string" && ORDER_STATUSES.has(body.value)) {
    return { order_id: body.order_id, expected_updated_at: body.expected_updated_at, action: body.action, value: body.value };
  }
  if (body.action === "payment_status" && typeof body.value === "string" && PAYMENT_STATUSES.has(body.value)) {
    return { order_id: body.order_id, expected_updated_at: body.expected_updated_at, action: body.action, value: body.value };
  }
  if (body.action === "admin_notes" && (body.value === null || typeof body.value === "string")) {
    const notes = typeof body.value === "string" ? body.value.trim() || null : null;
    if (notes !== null && notes.length > 2000) return null;
    return { order_id: body.order_id, expected_updated_at: body.expected_updated_at, action: body.action, value: notes };
  }
  return null;
}

function canTransitionOrderStatus(current: string, next: string, fulfilment: string): boolean {
  switch (current) {
    case "new": return next === "accepted" || next === "cancelled";
    case "accepted": return next === "preparing" || next === "cancelled";
    case "preparing": return next === "ready" || next === "cancelled";
    case "ready": return next === "cancelled" ||
      (fulfilment === "home_delivery" && next === "out_for_delivery") ||
      (fulfilment === "self_pickup" && next === "completed");
    case "out_for_delivery": return next === "completed";
    default: return false;
  }
}

function canTransitionPaymentStatus(current: string, next: string): boolean {
  switch (current) {
    case "pending": return next === "paid" || next === "failed";
    case "failed": return next === "pending" || next === "paid";
    case "paid": return next === "refunded";
    default: return false;
  }
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "POST");
  if (options) return options;
  if (request.method !== "POST") return methodNotAllowed("POST");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return withMethodCors(authorization.response, "POST");

  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request, REQUEST_BODY_TIMEOUT_MS);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "Request body too large";
    const timedOut = error instanceof Error && error.message === "Request body timed out";
    return invalidRequest(tooLarge ? 413 : timedOut ? 408 : 400);
  }

  const input = validateRequest(body);
  if (!input) return invalidRequest();

  try {
    const client = createServiceClient();
    const { data: current, error: readError } = await client.from("orders")
      .select("id, order_status, payment_status, fulfilment, updated_at")
      .eq("id", input.order_id)
      .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS))
      .maybeSingle();

    if (readError) {
      return jsonResponse({ error: { code: "update_unavailable", message: "The order could not be updated right now." } }, 503, "POST");
    }
    if (!current) return jsonResponse({ error: { code: "order_not_found", message: "Order not found." } }, 404, "POST");
    if (current.updated_at !== input.expected_updated_at) return safeConflict();
    if (typeof current.order_status !== "string" || !ORDER_STATUSES.has(current.order_status) ||
      typeof current.payment_status !== "string" || !PAYMENT_STATUSES.has(current.payment_status) ||
      typeof current.fulfilment !== "string" || !FULFILMENT_VALUES.has(current.fulfilment)) {
      return jsonResponse({ error: { code: "update_unavailable", message: "The order could not be updated right now." } }, 503, "POST");
    }

    if (input.action === "order_status" && !canTransitionOrderStatus(current.order_status, input.value, current.fulfilment)) {
      return safeConflict("invalid_transition");
    }
    if (input.action === "payment_status" && !canTransitionPaymentStatus(current.payment_status, input.value)) {
      return safeConflict("invalid_transition");
    }

    const updatedAt = new Date().toISOString();
    const patch = input.action === "order_status"
      ? { order_status: input.value, updated_at: updatedAt }
      : input.action === "payment_status"
      ? { payment_status: input.value, updated_at: updatedAt }
      : { admin_notes: input.value, updated_at: updatedAt };
    const { data: updated, error: updateError } = await client.from("orders")
      .update(patch)
      .eq("id", input.order_id)
      .eq("updated_at", input.expected_updated_at)
      .eq("order_status", current.order_status)
      .eq("payment_status", current.payment_status)
      .eq("fulfilment", current.fulfilment)
      .select("id, updated_at")
      .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS))
      .maybeSingle();

    if (updateError) {
      return jsonResponse({ error: { code: "update_unavailable", message: "The order could not be updated right now." } }, 503, "POST");
    }
    if (!updated) return safeConflict();
    if (typeof updated.id !== "string" || typeof updated.updated_at !== "string") {
      return jsonResponse({ error: { code: "update_unavailable", message: "The order could not be updated right now." } }, 503, "POST");
    }

    return jsonResponse({ order_id: updated.id, action: input.action, value: input.value, updated_at: updated.updated_at }, 200, "POST");
  } catch {
    return jsonResponse({ error: { code: "update_unavailable", message: "The order could not be updated right now." } }, 503, "POST");
  }
});
