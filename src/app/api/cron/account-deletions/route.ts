import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { reconcileDeletions } from "@/lib/server/account";
import { errorResponse } from "@/lib/http/handler";

export const maxDuration = 300;

/** Daily reconciliation (DESIGN §9.7). Vercel Cron sends Authorization: Bearer $CRON_SECRET. */
export async function GET(req: NextRequest) {
  try {
    const got = Buffer.from(req.headers.get("authorization") ?? "");
    const want = Buffer.from(`Bearer ${env().CRON_SECRET}`);
    if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
    return NextResponse.json(await reconcileDeletions());
  } catch (e) {
    return errorResponse(e, "cron.deletions");
  }
}
