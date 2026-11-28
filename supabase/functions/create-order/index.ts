import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { phoneRateLimitDigest, verifyTurnstile } from "../_shared/abuse-protection.ts";
import { isIsoDate, isPhone, isUuid, optionalString, positiveInteger, readJsonObject, requiredString } from "../_shared/validation.ts";

type OrderItemInput = { slug: string; quantity: number };

function validateItems(value: unknown): OrderItemInput[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 25) throw new Error("Add between 1 and 25 products to your order.");
  const seen = new Set<string>();
  return value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) throw new Error("Invalid order item.");
    const row = entry as Record<string, unknown>;
    const slug = requiredString(row.slug, "product", 100);
    if (!/^[a-z0-9-]+$/.test(slug) || seen.has(slug)) throw new Error("Invalid or duplicate product in order.");
    seen.add(slug);
    return { slug, quantity: positiveInteger(row.quantity, "quantity", 99) };
  });
}

function localToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

Deno.serve(async (request) => {
  const respond = (body: unknown, status = 200) => jsonResponse(body, status, "POST");
  const options = handleOptions(request, "POST");
  if (options) return options;
  if (request.method !== "POST") return methodNotAllowed("POST");

  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "Request body too large";
    return respond({ error: { code: tooLarge ? "request_too_large" : "invalid_request", message: tooLarge ? "The order details are too large." : "Please check the order details and try again." } }, tooLarge ? 413 : 400);
  }

  let customerName: string;
  let customerPhone: string;
  let fulfilment: string;
  let deliveryAddress: string | null;
  let neededBy: string;
  let customerNotes: string | null;
  let paymentMethod: string;
  let submissionKey: string;
  let turnstileToken: string;
  let items: OrderItemInput[];
  try {
    customerName = requiredString(body.customer_name, "customer name", 100);
    customerPhone = requiredString(body.customer_phone, "phone number", 24);
    if (!isPhone(customerPhone)) throw new Error("Enter a valid phone number.");
    fulfilment = requiredString(body.fulfilment, "fulfilment", 20);
    if (fulfilment !== "home_delivery" && fulfilment !== "self_pickup") throw new Error("Choose delivery or pickup.");
    deliveryAddress = optionalString(body.delivery_address, "delivery address", 500);
    if (fulfilment === "home_delivery" && !deliveryAddress) throw new Error("Enter your delivery address.");
    neededBy = requiredString(body.needed_by, "preferred date", 10);
    if (!isIsoDate(neededBy) || neededBy < localToday()) throw new Error("Choose today or a future date.");
    customerNotes = optionalString(body.customer_notes, "order notes", 1000);
    paymentMethod = requiredString(body.payment_method, "payment method", 20);
    if (paymentMethod !== "upi" && paymentMethod !== "pickup") throw new Error("Choose a payment preference.");
    submissionKey = requiredString(body.submission_key, "submission key", 36);
    if (!isUuid(submissionKey)) throw new Error("Please submit your order again.");
    turnstileToken = requiredString(body.turnstile_token, "security verification", 2048);
    items = validateItems(body.items);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid order details.";
    return respond({ error: { code: "invalid_order", message } }, 400);
  }

  const challenge = await verifyTurnstile(turnstileToken);
  if (challenge === "unavailable") {
    return respond({ error: { code: "protection_unavailable", message: "Secure order verification is temporarily unavailable. Please try again shortly." } }, 503);
  }
  if (challenge !== "verified") {
    return respond({ error: { code: "challenge_failed", message: "Please complete the security check and try again." } }, 403);
  }

  try {
    const client = createServiceClient();
    const phoneDigest = await phoneRateLimitDigest(customerPhone);
    const { data: withinRateLimit, error: rateLimitError } = await client.rpc("consume_order_rate_limit", {
      p_submission_key: submissionKey,
      p_phone_digest: phoneDigest,
    });
    if (rateLimitError || typeof withinRateLimit !== "string") {
      return respond({ error: { code: "protection_unavailable", message: "Secure order verification is temporarily unavailable. Please try again shortly." } }, 503);
    }
    if (withinRateLimit === "key_conflict") {
      return respond({ error: { code: "idempotency_conflict", message: "This retry key was used with different customer details. Please check with the bakery before starting a separate order." } }, 409);
    }
    if (withinRateLimit === "rate_limited") {
      return respond({ error: { code: "rate_limited", message: "Too many order attempts. Please wait a little while and try again." } }, 429);
    }
    if (withinRateLimit !== "allowed" && withinRateLimit !== "retry") {
      return respond({ error: { code: "protection_unavailable", message: "Secure order verification is temporarily unavailable. Please try again shortly." } }, 503);
    }

    const { data, error } = await client.rpc("create_customer_order", {
      p_customer_submission_key: submissionKey,
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_fulfilment: fulfilment,
      p_delivery_address: deliveryAddress,
      p_needed_by: neededBy,
      p_customer_notes: customerNotes,
      p_payment_method: paymentMethod,
      p_items: items,
    });
    if (error) {
      if (error.message.includes("idempotency_conflict")) {
        return respond({ error: { code: "idempotency_conflict", message: "This retry key was already used with different order details. The earlier order may have been saved; please check with the bakery before placing another order." } }, 409);
      }
      if (error.message.includes("product_unavailable")) {
        return respond({ error: { code: "product_unavailable", message: "A product in your bag is no longer available. Please refresh the menu and review your bag." } }, 409);
      }
      return respond({ error: { code: "order_failed", message: "We could not place your order right now. Your bag is still saved; please try again." } }, 500);
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (typeof result !== "object" || result === null || typeof (result as Record<string, unknown>).order_number !== "string") {
      return respond({ error: { code: "order_failed", message: "We could not confirm your order. Your bag is still saved; please try again." } }, 500);
    }
    const order = result as Record<string, unknown>;
    if (typeof order.order_id !== "string") {
      return respond({ error: { code: "order_failed", message: "We could not confirm your order. Your bag is still saved; please try again." } }, 500);
    }
    const [{ data: savedOrder, error: savedOrderError }, { data: savedItems, error: savedItemsError }] = await Promise.all([
      client.from("orders").select("order_number, subtotal").eq("id", order.order_id).maybeSingle(),
      client.from("order_items").select("product_name, quantity, unit_price, line_total").eq("order_id", order.order_id),
    ]);
    if (savedOrderError || savedItemsError || !savedOrder || !Array.isArray(savedItems)) {
      return respond({ error: { code: "order_failed", message: "We could not confirm your order. Your bag is still saved; please try again." } }, 500);
    }
    const subtotal = Number(savedOrder.subtotal);
    const savedOrderItems = savedItems.map((item) => ({
      product_name: item.product_name,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
      line_total: Number(item.line_total),
    }));
    if (typeof savedOrder.order_number !== "string" || !Number.isFinite(subtotal) || savedOrderItems.length === 0 || savedOrderItems.some((item) =>
      typeof item.product_name !== "string" || !Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
      !Number.isFinite(item.unit_price) || !Number.isFinite(item.line_total)
    )) {
      return respond({ error: { code: "order_failed", message: "We could not confirm your order. Your bag is still saved; please try again." } }, 500);
    }
    return respond({
      order_number: savedOrder.order_number,
      subtotal,
      items: savedOrderItems,
      duplicate: order.duplicate === true,
    }, order.duplicate === true ? 200 : 201);
  } catch {
    return respond({ error: { code: "order_unavailable", message: "We could not place your order right now. Your bag is still saved; please try again." } }, 503);
  }
});
