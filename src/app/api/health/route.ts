import { NextResponse } from "next/server";
import { withMaintenance } from "@/lib/db/context";

/** Health check (DESIGN §9.8). No secrets, no user data. */
export async function GET() {
  let db: "ok" | "error" = "error";
  try {
    await withMaintenance((c) => c.query("select 1"));
    db = "ok";
  } catch { /* reported as error */ }
  return NextResponse.json({ ok: db === "ok", db, version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local" },
    { status: db === "ok" ? 200 : 503, headers: { "cache-control": "no-store" } });
}
