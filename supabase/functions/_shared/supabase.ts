import { createClient } from "npm:@supabase/supabase-js@2";

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}
export function createPublicClient() {
  const url = requiredEnv("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
  if (!key) throw new Error("Missing public Supabase key");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
// Server-only: import this helper only in trusted functions, never browser code.
export function createServiceClient() {
  let key = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) {
    const configuredKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
    if (configuredKeys) {
      try {
        const parsed: unknown = JSON.parse(configuredKeys);
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
          const defaultKey = (parsed as Record<string, unknown>).default;
          if (typeof defaultKey === "string" && defaultKey) key = defaultKey;
        }
      } catch {
        throw new Error("Invalid server-only Supabase secret key configuration");
      }
    }
  }
  if (!key) throw new Error("Missing server-only Supabase secret key");
  return createClient(requiredEnv("SUPABASE_URL"), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
