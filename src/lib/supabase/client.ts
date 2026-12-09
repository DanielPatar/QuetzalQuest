"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser client: publishable key, Auth flows only. The browser never queries app tables. */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
