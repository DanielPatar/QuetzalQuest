import "server-only";
import { env } from "@/lib/env";

/**
 * Auth admin calls with the secret key (DESIGN §9.7). Only user deletion and existence checks.
 * Uses the documented GoTrue admin REST endpoints directly so no RLS-bypassing data client exists.
 */
async function admin(path: string, init: RequestInit): Promise<Response> {
  const e = env();
  return fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/${path}`, {
    ...init,
    headers: { apikey: e.SUPABASE_SECRET_KEY, Authorization: `Bearer ${e.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
}

export async function adminDeleteUser(userId: string): Promise<"deleted" | "absent" | "error"> {
  try {
    const r = await admin(`users/${encodeURIComponent(userId)}`, { method: "DELETE" });
    if (r.ok) return "deleted";
    if (r.status === 404) return "absent";
    return "error";
  } catch {
    return "error";
  }
}

export async function adminUserExists(userId: string): Promise<boolean | "error"> {
  try {
    const r = await admin(`users/${encodeURIComponent(userId)}`, { method: "GET" });
    if (r.ok) return true;
    if (r.status === 404) return false;
    return "error";
  } catch {
    return "error";
  }
}
