import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError } from "./errors";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

export const MAX_BODY = 64 * 1024;

/** CSRF defence (DESIGN §9.1): mutating requests must be JSON and come from our own origin. */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const site = new URL(env().NEXT_PUBLIC_SITE_URL).origin;
  if (!origin || origin !== site) throw new ApiError("FORBIDDEN_ORIGIN", 403);
}

export async function readJson<T extends z.ZodType>(req: NextRequest, schema: T, maxBytes = MAX_BODY): Promise<z.infer<T>> {
  assertSameOrigin(req);
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) throw new ApiError("BAD_REQUEST", 415);
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new ApiError("PAYLOAD_TOO_LARGE", 413);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new ApiError("PAYLOAD_TOO_LARGE", 413);
  let data: unknown;
  try { data = JSON.parse(new TextDecoder().decode(buf)); } catch { throw new ApiError("BAD_REQUEST", 400, { details: "json" }); }
  const p = schema.safeParse(data);
  if (!p.success) throw new ApiError("BAD_REQUEST", 400, { details: p.error.issues.slice(0, 3).map((i) => i.path.join(".") || i.code).join(",") });
  return p.data;
}

export function errorResponse(e: unknown, route: string) {
  if (e instanceof ApiError) {
    return NextResponse.json({ error: { code: e.code, ...e.extra } }, { status: e.status, headers: { "cache-control": "no-store" } });
  }
  log("error", "unhandled", { route, name: e instanceof Error ? e.name : "unknown", code: (e as { code?: string })?.code ?? null });
  return NextResponse.json({ error: { code: "INTERNAL" } }, { status: 500, headers: { "cache-control": "no-store" } });
}

export function route<C>(name: string, fn: (req: NextRequest, ctx: C) => Promise<Response | unknown>) {
  return async (req: NextRequest, ctx: C) => {
    const started = Date.now();
    try {
      const out = await fn(req, ctx);
      const res = out instanceof Response ? out : NextResponse.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
      log("info", "request", { route: name, status: res.status, latency_ms: Date.now() - started });
      return res;
    } catch (e) {
      const res = errorResponse(e, name);
      log(res.status >= 500 ? "error" : "info", "request", { route: name, status: res.status, latency_ms: Date.now() - started });
      return res;
    }
  };
}

export const IdParam = z.object({ id: z.uuid() });
export async function idFrom(ctx: { params: Promise<{ id: string }> }): Promise<string> {
  const p = IdParam.safeParse(await ctx.params);
  if (!p.success) throw new ApiError("NOT_FOUND", 404);
  return p.data.id;
}
