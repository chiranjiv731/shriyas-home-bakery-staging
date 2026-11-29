import { authorizeAdmin } from "../_shared/admin-auth.ts";
import { handleOptions, jsonResponse, methodNotAllowed } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";

const ALLOWED_STATUSES = new Set([
  "new",
  "contacted",
  "quoted",
  "accepted",
  "declined",
  "converted",
]);
const ALLOWED_PARAMETERS = new Set(["page", "pageSize", "status", "search", "sort", "order"]);
const LIST_FIELDS = "id, reference_number, customer_name, customer_phone, occasion, flavour, size_label, preferred_date, status, created_at, updated_at";

function badRequest(message: string): Response {
  return jsonResponse({ error: { code: "invalid_query", message } }, 400);
}

function oneParameter(params: URLSearchParams, name: string): string | null | undefined {
  const values = params.getAll(name);
  if (values.length > 1) return undefined;
  return values[0] ?? null;
}

function parsePositiveInteger(value: string | null, fallback: number, maximum?: number): number | null {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || (maximum !== undefined && parsed > maximum)) return null;
  return parsed;
}

function escapeLikeSearch(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`)
    .replace(/"/g, '\\"');
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request, "GET");
  if (options) return options;
  if (request.method !== "GET") return methodNotAllowed("GET");

  const authorization = await authorizeAdmin(request);
  if (!authorization.user) return authorization.response;

  const params = new URL(request.url).searchParams;
  for (const name of params.keys()) {
    if (!ALLOWED_PARAMETERS.has(name)) return badRequest("One or more query parameters are not supported.");
  }
  const rawPage = oneParameter(params, "page");
  const rawPageSize = oneParameter(params, "pageSize");
  const rawStatus = oneParameter(params, "status");
  const rawSearch = oneParameter(params, "search");
  const rawSort = oneParameter(params, "sort");
  const rawOrder = oneParameter(params, "order");
  if ([rawPage, rawPageSize, rawStatus, rawSearch, rawSort, rawOrder].some((value) => value === undefined)) {
    return badRequest("Each query parameter may be provided only once.");
  }

  const page = parsePositiveInteger(rawPage ?? null, 1);
  const pageSize = parsePositiveInteger(rawPageSize ?? null, 20, 50);
  if (page === null || pageSize === null) {
    return badRequest("Page must be positive and pageSize must be between 1 and 50.");
  }
  const offset = (page - 1) * pageSize;
  const end = offset + pageSize - 1;
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(end)) {
    return badRequest("Page is outside the supported range.");
  }

  const status = rawStatus?.trim() ?? "";
  if (status && !ALLOWED_STATUSES.has(status)) return badRequest("Status is not supported.");

  const search = rawSearch?.trim() ?? "";
  if (search.length > 100 || /[\u0000-\u001F\u007F]/u.test(search)) {
    return badRequest("Search must be 100 characters or fewer and contain no control characters.");
  }

  const sort = rawSort ?? "created_at";
  if (sort !== "created_at" && sort !== "preferred_date") {
    return badRequest("Sort must be created_at or preferred_date.");
  }
  const order = rawOrder ?? "desc";
  if (order !== "asc" && order !== "desc") return badRequest("Order must be asc or desc.");

  try {
    let query = createServiceClient()
      .from("custom_cake_inquiries")
      .select(LIST_FIELDS, { count: "exact" });

    if (status) query = query.eq("status", status);
    if (search) {
      const pattern = `"%${escapeLikeSearch(search)}%"`;
      query = query.or([
        `reference_number.ilike.${pattern}`,
        `customer_name.ilike.${pattern}`,
        `customer_phone.ilike.${pattern}`,
      ].join(","));
    }

    const { data, count, error } = await query
      .order(sort, { ascending: order === "asc" })
      .range(offset, end);

    if (error || data === null || count === null) {
      return jsonResponse({ error: { code: "inquiries_unavailable", message: "Inquiries are temporarily unavailable." } }, 500);
    }

    return jsonResponse({
      inquiries: data,
      pagination: {
        page,
        pageSize,
        total: count,
        totalPages: Math.ceil(count / pageSize),
      },
    });
  } catch {
    return jsonResponse({ error: { code: "inquiries_unavailable", message: "Inquiries are temporarily unavailable." } }, 500);
  }
});
