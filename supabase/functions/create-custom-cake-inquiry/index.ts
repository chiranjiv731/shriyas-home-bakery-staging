import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { verifyTurnstile } from "../_shared/abuse-protection.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  isIsoDate,
  isPhone,
  readJsonObject,
  requiredString,
} from "../_shared/validation.ts";

const TURNSTILE_ACTION = "custom_cake_inquiry";
const PHONE_WINDOW_MS = 15 * 60 * 1000;
const MAX_INQUIRIES_PER_PHONE = 3;
const DATABASE_TIMEOUT_MS = 8_000;
const ALLOWED_FLAVOURS = new Set([
  "Chocolate truffle",
  "Vanilla",
  "Red velvet",
  "Lotus Biscoff",
  "Something else",
]);
const ALLOWED_SIZES = new Set(["½ kg · serves 6–8", "1 kg · serves 10–12"]);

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

function cleanText(value: unknown, field: string, max: number): string {
  const text = requiredString(value, field, max).normalize("NFC");
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(text)) {
    throw new Error(`Please check the ${field} field.`);
  }
  return text;
}

function optionalText(value: unknown, field: string, max: number): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw new Error(`Please check the ${field} field.`);
  const normalized = value.normalize("NFC").trim();
  if (!normalized) return null;
  if (normalized.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(normalized)) {
    throw new Error(`Please check the ${field} field.`);
  }
  return normalized;
}

function hasOnlyExpectedKeys(body: Record<string, unknown>): boolean {
  const expected = new Set([
    "customer_name",
    "customer_phone",
    "occasion",
    "flavour",
    "size_label",
    "preferred_date",
    "cake_message",
    "instructions",
    "turnstile_token",
  ]);
  return Object.keys(body).length === expected.size &&
    Object.keys(body).every((key) => expected.has(key));
}

Deno.serve(async (request) => {
  const respond = (body: unknown, status = 200) =>
    jsonResponse(body, status, "POST");
  const options = handleOptions(request, "POST");
  if (options) return options;
  if (request.method !== "POST") return methodNotAllowed("POST");

  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request, 10_000);
  } catch (error) {
    const tooLarge = error instanceof Error &&
      error.message === "Request body too large";
    const timedOut = error instanceof Error &&
      error.message === "Request body timed out";
    return respond({
      error: {
        code: tooLarge ? "request_too_large" : timedOut ? "request_timeout" : "invalid_request",
        message: tooLarge
          ? "Your inquiry is too large. Please shorten the details and try again."
          : timedOut
          ? "The request took too long. Please try again."
          : "Please check the inquiry details and try again.",
      },
    }, tooLarge ? 413 : timedOut ? 408 : 400);
  }

  let customerName: string;
  let customerPhone: string;
  let occasion: string;
  let flavour: string | null;
  let sizeLabel: string | null;
  let preferredDate: string;
  let cakeMessage: string | null;
  let instructions: string | null;
  let turnstileToken: string;
  try {
    if (!hasOnlyExpectedKeys(body)) throw new Error("Please check the inquiry details and try again.");
    customerName = cleanText(body.customer_name, "name", 100);
    customerPhone = cleanText(body.customer_phone, "phone number", 24);
    if (!isPhone(customerPhone)) throw new Error("Enter a valid phone number.");
    // Store a canonical phone representation for consistent inquiry throttling.
    customerPhone = customerPhone.replace(/[ ()-]/g, "");
    occasion = cleanText(body.occasion, "occasion", 120);
    flavour = optionalText(body.flavour, "flavour", 100);
    if (flavour !== null && !ALLOWED_FLAVOURS.has(flavour)) {
      throw new Error("Choose one of the listed cake flavours.");
    }
    sizeLabel = optionalText(body.size_label, "cake size", 80);
    if (sizeLabel !== null && !ALLOWED_SIZES.has(sizeLabel)) {
      throw new Error("Choose one of the listed cake sizes.");
    }
    preferredDate = requiredString(body.preferred_date, "preferred date", 10);
    if (!isIsoDate(preferredDate) || preferredDate < localToday()) {
      throw new Error("Choose today or a future date.");
    }
    cakeMessage = optionalText(body.cake_message, "cake message", 150);
    instructions = optionalText(body.instructions, "additional instructions", 1500);
    turnstileToken = requiredString(body.turnstile_token, "secure verification", 2048);
  } catch (error) {
    return respond({
      error: {
        code: "invalid_inquiry",
        message: error instanceof Error
          ? error.message
          : "Please check the inquiry details and try again.",
      },
    }, 400);
  }

  const challenge = await verifyTurnstile(turnstileToken, TURNSTILE_ACTION);
  if (challenge === "unavailable") {
    return respond({
      error: {
        code: "protection_unavailable",
        message: "Secure verification is temporarily unavailable. Please try again shortly.",
      },
    }, 503);
  }
  if (challenge !== "verified") {
    return respond({
      error: {
        code: "challenge_failed",
        message: "Please complete the secure verification and try again.",
      },
    }, 403);
  }

  try {
    const client = createServiceClient();
    const cutoff = new Date(Date.now() - PHONE_WINDOW_MS).toISOString();
    const { count, error: limitError } = await client
      .from("custom_cake_inquiries")
      .select("id", { count: "exact", head: true })
      .eq("customer_phone", customerPhone)
      .gte("created_at", cutoff)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));

    if (limitError || count === null) {
      return respond({
        error: {
          code: "protection_unavailable",
          message: "We could not safely accept the inquiry right now. Please try again shortly.",
        },
      }, 503);
    }
    if (count >= MAX_INQUIRIES_PER_PHONE) {
      return respond({
        error: {
          code: "rate_limited",
          message: "Several inquiries were recently sent from this number. Please wait a little while or contact the bakery directly.",
        },
      }, 429);
    }

    const { data, error } = await client
      .from("custom_cake_inquiries")
      .insert({
        customer_name: customerName,
        customer_phone: customerPhone,
        occasion,
        flavour,
        size_label: sizeLabel,
        preferred_date: preferredDate,
        cake_message: cakeMessage,
        instructions,
      })
      .select("reference_number")
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS))
      .single();

    if (error || !data || typeof data.reference_number !== "string" ||
      !data.reference_number.trim()) {
      return respond({
        error: {
          code: "inquiry_unavailable",
          message: "We could not confirm your inquiry. Please contact the bakery before trying again.",
        },
      }, 503);
    }

    return respond({ reference_number: data.reference_number }, 201);
  } catch {
    return respond({
      error: {
        code: "inquiry_unavailable",
        message: "We could not confirm your inquiry. Please contact the bakery before trying again.",
      },
    }, 503);
  }
});
