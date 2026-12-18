import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type InquiryStatus = "new" | "contacted" | "quoted" | "accepted" | "declined" | "converted";
export type OrderStatus = "new" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type OrderFulfilment = "home_delivery" | "self_pickup";

export type InquiryListItem = {
  id: string;
  reference_number: string;
  customer_name: string;
  customer_phone: string;
  occasion: string;
  flavour: string | null;
  size_label: string | null;
  preferred_date: string;
  status: InquiryStatus;
  created_at: string;
  updated_at: string;
};

export type InquiryDetail = InquiryListItem & {
  cake_message: string | null;
  instructions: string | null;
  admin_notes: string | null;
};

export type InquiryListResponse = {
  inquiries: InquiryListItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

export type AdminOrderSummary = {
  id: string;
  order_number: string;
  customer_name: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  needed_by: string | null;
  fulfilment: OrderFulfilment;
  subtotal: number;
  total: number;
  currency: string;
  created_at: string;
};

export type AdminOrderItem = {
  product_id: string | null;
  product_slug: string | null;
  product_name: string;
  unit_label: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

export type AdminOrderDetail = Omit<AdminOrderSummary, "created_at"> & {
  customer_phone: string | null;
  delivery_address: string | null;
  customer_notes: string | null;
  payment_method: string;
  delivery_fee: number;
  updated_at: string;
};

export type AdminPaymentSettings = {
  upi_id: string | null;
  qr_image_path: string | null;
  qr_image_url: string | null;
  upi_enabled: boolean;
  updated_at: string;
};

export type AdminOrdersPage = {
  orders: AdminOrderSummary[];
  pagination: { limit: number; offset: number; total: number };
};

export type AdminOrderWithItems = { order: AdminOrderDetail; items: AdminOrderItem[] };

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  category: "Bakes" | "Desserts" | "Cookies" | "Sweets";
  description: string;
  price: number;
  unit_label: string;
  image_url: string;
  image_alt: string | null;
  badge: string | null;
  sort_order: number;
  is_available: boolean;
  is_visible: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminProductsPage = {
  products: AdminProduct[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

export type AdminProductInput = Omit<AdminProduct, "id" | "created_at" | "updated_at">;

export class AdminApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = "AdminApiError";
  }
}

async function invoke<T>(functionPath: string, method: "GET" | "POST" = "GET", body?: Record<string, unknown> | FormData): Promise<T> {
  const client = getSupabaseBrowserClient();
  const { data, error } = await client.functions.invoke<T>(functionPath, { method, ...(body ? { body } : {}) });
  if (error) {
    const response = error.context instanceof Response ? error.context : null;
    const status = response?.status;
    let errorCode: string | undefined;
    let errorMessage: string | undefined;
    if (response) {
      try {
        const payload = await response.clone().json() as { error?: { code?: unknown; message?: unknown } };
        if (typeof payload.error?.code === "string") errorCode = payload.error.code;
        if (typeof payload.error?.message === "string") errorMessage = payload.error.message;
      } catch { /* Keep the safe fallback error when the response is not JSON. */ }
    }
    if (status === 401) {
      if (typeof window !== "undefined") window.dispatchEvent(new Event("admin:session-expired"));
      await client.auth.signOut().catch(() => undefined);
      throw new AdminApiError("Your session expired. Please sign in again.", status);
    }
    if (status === 403) throw new AdminApiError("This account is not authorized to access admin tools.", status, errorCode);
    if (status === 400 && functionPath === "admin-products" && errorCode === "invalid_product") {
      const message = errorMessage === "The product contains unsupported fields."
        ? errorMessage
        : "Product details were not accepted. Check the form fields and try again.";
      throw new AdminApiError(message, status, errorCode);
    }
    if (status === 400 && functionPath === "admin-payment-settings") {
      const safePaymentMessages = new Set([
        "Add a valid UPI ID and QR image before enabling UPI.",
        "Payment settings could not be saved. Please try again.",
      ]);
      throw new AdminApiError(errorMessage && safePaymentMessages.has(errorMessage) ? errorMessage : "Payment settings were not accepted. Check the UPI ID and QR image.", status, errorCode);
    }
    if (status === 404) {
      const isOrderFunction = functionPath.startsWith("admin-orders") || functionPath === "admin-order-update";
      const isProductFunction = functionPath.startsWith("admin-products");
      const isPaymentFunction = functionPath === "admin-payment-settings";
      throw new AdminApiError(isOrderFunction ? "Order not found." : isProductFunction ? "Product not found." : isPaymentFunction ? "Payment settings could not be found." : "Inquiry not found.", status, errorCode);
    }
    if (status === 409) {
      if (errorCode === "product_slug_conflict") throw new AdminApiError("A product already uses that slug.", status, errorCode);
      if (errorCode === "product_conflict") throw new AdminApiError(errorMessage ?? "The product conflicts with an existing record. Please review the values and try again.", status, errorCode);
      if (errorCode === "image_in_use") throw new AdminApiError("This image is still used by a product.", status, errorCode);
      const message = errorCode === "invalid_transition"
        ? "This order cannot be changed to that status."
        : "This order changed after you opened it. Reload it before trying again.";
      throw new AdminApiError(message, status, errorCode);
    }
    throw new AdminApiError("The request could not be completed. Please try again.", status, errorCode);
  }
  if (data === null || data === undefined) throw new AdminApiError("The server returned an unexpected response.");
  return data;
}

export async function verifyAdminAccess(): Promise<void> {
  const result = await invoke<{ isAdmin: boolean }>("admin-check", "POST", {});
  if (result.isAdmin !== true) throw new AdminApiError("This account is not authorized to use the admin dashboard.", 403, "forbidden");
}

export async function fetchAdminOrders(options: {
  limit: number;
  offset: number;
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
}): Promise<AdminOrdersPage> {
  const params = new URLSearchParams({ limit: String(options.limit), offset: String(options.offset) });
  if (options.orderStatus) params.set("order_status", options.orderStatus);
  if (options.paymentStatus) params.set("payment_status", options.paymentStatus);
  return invoke<AdminOrdersPage>(`admin-orders?${params.toString()}`);
}

export async function fetchAdminOrderDetails(orderId: string): Promise<AdminOrderWithItems> {
  const params = new URLSearchParams({ order_id: orderId });
  return invoke<AdminOrderWithItems>(`admin-orders?${params.toString()}`);
}

export type AdminOrderUpdateInput =
  | { order_id: string; expected_updated_at: string; action: "order_status"; value: OrderStatus }
  | { order_id: string; expected_updated_at: string; action: "payment_status"; value: PaymentStatus }
  | { order_id: string; expected_updated_at: string; action: "admin_notes"; value: string | null };

export type AdminOrderUpdateResult = {
  order_id: string;
  action: AdminOrderUpdateInput["action"];
  value: OrderStatus | PaymentStatus | string | null;
  updated_at: string;
};

export async function updateAdminOrder(input: AdminOrderUpdateInput): Promise<AdminOrderUpdateResult> {
  return invoke<AdminOrderUpdateResult>("admin-order-update", "POST", input);
}

export function listAdminInquiries(options: {
  page: number;
  pageSize: number;
  search: string;
  status: string;
}): Promise<InquiryListResponse> {
  const params = new URLSearchParams({
    page: String(options.page),
    pageSize: String(options.pageSize),
    sort: "created_at",
    order: "desc",
  });
  if (options.search) params.set("search", options.search);
  if (options.status) params.set("status", options.status);
  return invoke<InquiryListResponse>(`admin-inquiries?${params.toString()}`);
}

export async function getAdminInquiry(id: string): Promise<InquiryDetail> {
  const params = new URLSearchParams({ id });
  const result = await invoke<{ inquiry: InquiryDetail }>(`admin-inquiry-detail?${params.toString()}`);
  return result.inquiry;
}

export async function updateAdminInquiry(input: {
  id: string;
  status?: InquiryStatus;
  admin_notes?: string | null;
}): Promise<InquiryDetail> {
  const result = await invoke<{ inquiry: InquiryDetail }>("admin-update-inquiry", "POST", input);
  return result.inquiry;
}

export async function listAdminProducts(options: {
  page: number;
  pageSize: number;
  search: string;
  category: string;
  availability: "" | "available" | "unavailable";
  visibility: "" | "visible" | "hidden";
}): Promise<AdminProductsPage> {
  const params = new URLSearchParams({ page: String(options.page), pageSize: String(options.pageSize) });
  if (options.search) params.set("search", options.search);
  if (options.category) params.set("category", options.category);
  if (options.availability) params.set("availability", options.availability);
  if (options.visibility) params.set("visibility", options.visibility);
  return invoke<AdminProductsPage>(`admin-products?${params.toString()}`);
}

export function saveAdminProduct(action: "create", input: AdminProductInput): Promise<AdminProduct>;
export function saveAdminProduct(action: "update", input: AdminProductInput & { id: string }): Promise<AdminProduct>;
export async function saveAdminProduct(action: "create" | "update", input: AdminProductInput | (AdminProductInput & { id: string })): Promise<AdminProduct> {
  const payload: Record<string, unknown> = { action, ...input };
  // The backend intentionally treats a product's slug as immutable after creation.
  if (action === "update") delete payload.slug;
  const result = await invoke<{ product: AdminProduct }>("admin-products", "POST", payload);
  return result.product;
}

export async function uploadAdminProductImage(file: File): Promise<{ path: string; url: string }> {
  const form = new FormData();
  form.set("action", "upload");
  form.set("file", file);
  const result = await invoke<{ image: { path: string; url: string } }>("admin-product-images", "POST", form);
  return result.image;
}

export async function removeAdminProductImage(path: string): Promise<void> {
  await invoke<{ removed: boolean }>("admin-product-images", "POST", { action: "remove", path });
}
export async function fetchAdminPaymentSettings(): Promise<AdminPaymentSettings> {
  const result = await invoke<{ settings: AdminPaymentSettings }>("admin-payment-settings");
  return result.settings;
}

export async function saveAdminPaymentSettings(input: { upi_id: string | null; upi_enabled: boolean }): Promise<AdminPaymentSettings> {
  const result = await invoke<{ settings: AdminPaymentSettings }>("admin-payment-settings", "POST", { action: "save", ...input });
  return result.settings;
}

export async function uploadAdminPaymentQr(file: File): Promise<AdminPaymentSettings> {
  const form = new FormData();
  form.set("action", "upload");
  form.set("file", file);
  const result = await invoke<{ settings: AdminPaymentSettings }>("admin-payment-settings", "POST", form);
  return result.settings;
}

export async function removeAdminPaymentQr(): Promise<AdminPaymentSettings> {
  const result = await invoke<{ settings: AdminPaymentSettings }>("admin-payment-settings", "POST", { action: "remove_qr" });
  return result.settings;
}
