import type { User } from "npm:@supabase/supabase-js@2";
import { jsonResponse } from "./http.ts";
import { createPublicClient, createServiceClient } from "./supabase.ts";

type AdminAuthorization =
  | { user: User; response?: never }
  | { user?: never; response: Response };

function unauthorized(): Response {
  return jsonResponse({ error: { code: "unauthorized", message: "Authentication is required." } }, 401);
}

function authorizationUnavailable(): Response {
  return jsonResponse({ error: { code: "authorization_unavailable", message: "Authorization is temporarily unavailable." } }, 503);
}

/** Validate the caller's Supabase access token and require an admin_users row. */
export async function authorizeAdmin(request: Request): Promise<AdminAuthorization> {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i);
  if (!match) return { response: unauthorized() };

  let user: User | null;
  try {
    const { data, error } = await createPublicClient().auth.getUser(match[1]);
    if (error) {
      const status = "status" in error ? error.status : undefined;
      return { response: status === 401 || status === 403 ? unauthorized() : authorizationUnavailable() };
    }
    if (!data.user) return { response: unauthorized() };
    user = data.user;
  } catch {
    return { response: authorizationUnavailable() };
  }

  try {
    const { data, error } = await createServiceClient()
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      return { response: authorizationUnavailable() };
    }
    if (!data) {
      return {
        response: jsonResponse({ error: { code: "forbidden", message: "Admin access is required." } }, 403),
      };
    }

    return { user };
  } catch {
    return { response: authorizationUnavailable() };
  }
}
