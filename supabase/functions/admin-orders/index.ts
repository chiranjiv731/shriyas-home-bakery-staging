import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { isUuid } from "../_shared/validation.ts";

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
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_OFFSET = 100_000;
const QUERY_TIMEOUT_MS = 8_000;

const ORDER_LIST_FIELDS = "id, order_number, customer_name, order_status, payment_status, needed_by, fulfilment, subtotal, total, currency, created_at";
const ORDER_DETAIL_FIELDS = "id, order_number, customer_name, customer_phone, fulfilment, delivery_address, needed_by, customer_notes, payment_method, order_status, payment_status, currency, subtotal, delivery_fee, total, updated_at";
const ORDER_ITEM_FIELDS = "product_id, product_slug, product_name, unit_label, quantity, unit_price, line_total";

function invalidQuery(): Response {
  return jsonResponse({ error: { code: "invalid_query", message: "Invalid request parameters." } }, 400);
}

function oneParameter(url: URL, name: string): string | null {
  const values = url.searchParams.getAll(name);
  if (values.length > 1) throw new Error("Repeated parameter");
  return values[0] ?? null;
}

function rejectUnknownParameters(url: URL): void {
  const allowed = new Set(["order_id", "limit", "offset", "order_status", "payment_status"]);
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) throw new Error("Unknown parameter");
  }
}

function parseInteger(value: string | null, fallback: number, maximum: number): number {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new Error("Invalid integer");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) throw new Error("Integer out of range");
  return parsed;
}

function isFulfilment(value: unknown): value is string {
  return typeof value === "string" && FULFILMENT_VALUES.has(value);
}

function logQueryError(context: string, error: unknown): void {
  const technicalError = error && typeof error === "object"
    ? error as { code?: unknown; message?: unknown; name?: unknown }
    : null;
  console.error("[admin-orders] query failure", {
    context,
    code: typeof technicalError?.code === "string" ? technicalError.code : undefined,
    name: typeof technicalError?.name === "string" ? technicalError.name : undefined,
    message: typeof technicalError?.message === "string" ? technicalError.message.slice(0, 300) : "Unknown error",
  });
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "GET");
  if (options) return options;
  if (request.method !== "GET") return methodNotAllowed("GET");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return authorization.response;

  let orderId: string | null;
  let limit: number;
  let offset: number;
  let orderStatus: string | null;
  let paymentStatus: string | null;
  try {
    const url = new URL(request.url);
    rejectUnknownParameters(url);
    orderId = oneParameter(url, "order_id");
    limit = parseInteger(oneParameter(url, "limit"), DEFAULT_LIMIT, MAX_LIMIT);
    offset = parseInteger(oneParameter(url, "offset"), 0, MAX_OFFSET);
    orderStatus = oneParameter(url, "order_status");
    paymentStatus = oneParameter(url, "payment_status");

    if (limit < 1 || (orderStatus !== null && !ORDER_STATUSES.has(orderStatus)) ||
      (paymentStatus !== null && !PAYMENT_STATUSES.has(paymentStatus))) {
      throw new Error("Invalid filter");
    }
    if (orderId !== null && (!isUuid(orderId) || url.searchParams.size !== 1)) {
      throw new Error("Invalid order identifier");
    }
  } catch {
    return invalidQuery();
  }

  try {
    const client = createServiceClient();

    if (orderId !== null) {
      const [{ data: order, error: orderError }, { data: items, error: itemError }] = await Promise.all([
        client.from("orders")
          .select(ORDER_DETAIL_FIELDS)
          .eq("id", orderId)
          .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS))
          .maybeSingle(),
        client.from("order_items")
          .select(ORDER_ITEM_FIELDS)
          .eq("order_id", orderId)
          .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS)),
      ]);

      if (orderError || itemError || !Array.isArray(items)) {
        if (orderError) logQueryError("detail.orders", orderError);
        if (itemError) logQueryError("detail.order_items", itemError);
        if (!Array.isArray(items)) {
          console.error("[admin-orders] unexpected query result", { context: "detail.order_items", reason: "items_not_array" });
        }
        return jsonResponse({ error: { code: "orders_unavailable", message: "Order details are temporarily unavailable." } }, 503);
      }
      if (!order) return jsonResponse({ error: { code: "order_not_found", message: "Order not found." } }, 404);
      if (!isFulfilment(order.fulfilment)) {
        console.error("[admin-orders] unexpected query result", { context: "detail.orders", reason: "invalid_fulfilment" });
        return jsonResponse({ error: { code: "orders_unavailable", message: "Order details are temporarily unavailable." } }, 503);
      }
      return jsonResponse({ order, items });
    }

    let query = client.from("orders")
      .select(ORDER_LIST_FIELDS, { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1)
      .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS));
    if (orderStatus !== null) query = query.eq("order_status", orderStatus);
    if (paymentStatus !== null) query = query.eq("payment_status", paymentStatus);

    const { data: orders, error, count } = await query;
    if (error || !Array.isArray(orders) || count === null || orders.some(order => !isFulfilment(order.fulfilment))) {
      if (error) logQueryError("list.orders", error);
      if (!Array.isArray(orders)) {
        console.error("[admin-orders] unexpected query result", { context: "list.orders", reason: "orders_not_array" });
      } else if (count === null) {
        console.error("[admin-orders] unexpected query result", { context: "list.orders", reason: "count_missing" });
      } else if (orders.some(order => !isFulfilment(order.fulfilment))) {
        console.error("[admin-orders] unexpected query result", { context: "list.orders", reason: "invalid_fulfilment" });
      }
      return jsonResponse({ error: { code: "orders_unavailable", message: "Orders are temporarily unavailable." } }, 503);
    }

    return jsonResponse({ orders, pagination: { limit, offset, total: count } });
  } catch (error) {
    logQueryError("request", error);
    return jsonResponse({ error: { code: "orders_unavailable", message: "Orders are temporarily unavailable." } }, 503);
  }
});
