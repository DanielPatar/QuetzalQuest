import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { env } from "@/lib/env";

export type AiFailure = "TIMEOUT" | "INVALID_OUTPUT" | "SAFETY_BLOCK" | "PROVIDER_ERROR" | "AI_UNAVAILABLE";
export type AiUsage = { model: string; inputTokens: number; outputTokens: number; thinkingTokens: number | null; latencyMs: number; costUsd: number };
/** Provider error detail for diagnostics: HTTP status and a short, key-redacted message. Never contains user text. */
export type AiErrorDetail = { status?: number; message?: string };
export type AiResult<T> = { ok: true; data: T; usage: AiUsage; attempts: number } | { ok: false; code: AiFailure; usage: AiUsage; attempts: number; detail?: AiErrorDetail };

function redact(msg: string): string {
  return msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, "<redacted>").replace(/key=[^&\s"]+/gi, "key=<redacted>").slice(0, 300);
}

let client: GoogleGenAI | null = null;
let fetchOverride: typeof fetch | undefined;

/** Test seam: route provider HTTP through a test double. Never used in production code paths. */
export function setAiFetchForTests(f: typeof fetch | undefined) { fetchOverride = f; client = null; }

function ai(): GoogleGenAI {
  if (client) return client;
  const e = env();
  client = new GoogleGenAI({
    apiKey: e.GEMINI_API_KEY,
    httpOptions: { ...(e.GEMINI_BASE_URL ? { baseUrl: e.GEMINI_BASE_URL } : {}), ...(fetchOverride ? { fetch: fetchOverride } : {}) },
  });
  return client;
}

// Circuit breaker (DESIGN §7.9): ≥ 5 provider failures within 2 min opens it for 60 s.
const failures: number[] = [];
let openUntil = 0;
function noteFailure(now = Date.now()) {
  failures.push(now);
  while (failures.length && failures[0] < now - 120_000) failures.shift();
  if (failures.length >= 5) { openUntil = now + 60_000; failures.length = 0; }
}
export function resetBreakerForTests() { failures.length = 0; openUntil = 0; }

export function estimateCost(model: string, inTok: number, outTok: number): number {
  const p = env().AI_PRICE_TABLE[model];
  if (!p) return 0;
  return (inTok * p.input_per_m + outTok * p.output_per_m) / 1_000_000;
}

// Length/count/range limits make Gemini's constrained decoder exceed its state budget
// ("schema produces a constraint that has too many states", HTTP 400, seen 2026-12-10 on real Gemini).
// The provider gets the SHAPE only (types, enums, required, nullability); every limit is still enforced
// by the full Zod schema + post-validation on our side before anything is stored or shown.
const DROPPED_KEYWORDS = new Set(["$schema", "minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum",
  "exclusiveMinimum", "exclusiveMaximum", "pattern", "format", "default", "additionalProperties"]);

function stripConstraints(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripConstraints);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "properties" && v && typeof v === "object") {
      // property NAMES (e.g. rule.pattern) are data, not keywords: keep every key, strip inside each value
      out[k] = Object.fromEntries(Object.entries(v).map(([name, sub]) => [name, stripConstraints(sub)]));
    } else if (!DROPPED_KEYWORDS.has(k)) out[k] = stripConstraints(v);
  }
  return out;
}

/** JSON Schema for the provider, derived from the Zod schema (single source of truth, DESIGN §7.3). */
export function toProviderSchema(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as Record<string, unknown>;
  return stripConstraints(js) as Record<string, unknown>;
}

type Call<T> = {
  model: string;
  system: string;
  input: unknown;             // JSON envelope; serialised as data, never concatenated into instructions
  schema: z.ZodType<T>;
  timeoutMs: number;
  /** Overrides GEMINI_THINKING_LEVEL for this call (benchmark use). */
  thinkingLevel?: "minimal" | "low" | "medium" | "high" | "provider-default";
  /** Extra deterministic checks; return an error string to reject. */
  check?: (v: T) => string | null;
};

/**
 * One structured call with: storage off (store:false), timeout, 1 retry on transient errors,
 * 1 retry on invalid output (with the validation summary appended). Never fabricates output.
 */
export async function generateJson<T>(c: Call<T>): Promise<AiResult<T>> {
  const usage: AiUsage = { model: c.model, inputTokens: 0, outputTokens: 0, thinkingTokens: null, latencyMs: 0, costUsd: 0 };
  if (Date.now() < openUntil) return { ok: false, code: "AI_UNAVAILABLE", usage, attempts: 0 };
  const providerSchema = toProviderSchema(c.schema);
  const thinking = c.thinkingLevel ?? env().GEMINI_THINKING_LEVEL;
  const started = Date.now();
  const deadline = started + c.timeoutMs;
  let note = "";
  let attempts = 0;
  let transientRetried = false;
  let invalidRetried = false;
  let lastCode: AiFailure = "PROVIDER_ERROR";
  let detail: AiErrorDetail | undefined;

  while (Date.now() < deadline) {
    attempts++;
    const remaining = deadline - Date.now();
    try {
      const res = await ai().interactions.create(
        {
          model: c.model,
          system_instruction: c.system,
          input: JSON.stringify({ data: c.input, ...(note ? { previous_output_problem: note } : {}) }),
          store: false,
          ...(thinking !== "provider-default" ? { generation_config: { thinking_level: thinking } } : {}),
          response_format: { type: "text", mime_type: "application/json", schema: providerSchema },
        } as never,
        { timeout_ms: remaining, retries: { strategy: "none" }, signal: AbortSignal.timeout(remaining) },
      ) as { status?: string; output_text?: string; usage?: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number } };
      usage.inputTokens += res.usage?.total_input_tokens ?? 0;
      usage.outputTokens += res.usage?.total_output_tokens ?? 0;
      if (res.usage?.total_thought_tokens != null) usage.thinkingTokens = (usage.thinkingTokens ?? 0) + res.usage.total_thought_tokens;
      if (!res.output_text) {
        lastCode = res.status === "failed" || res.status === "incomplete" ? "SAFETY_BLOCK" : "INVALID_OUTPUT";
        if (lastCode === "SAFETY_BLOCK") break;
        if (invalidRetried) break;
        invalidRetried = true; note = "Empty output. Return only JSON that matches the schema."; continue;
      }
      let parsed: unknown;
      try { parsed = JSON.parse(res.output_text); } catch { parsed = undefined; }
      const v = c.schema.safeParse(parsed);
      const extra = v.success && c.check ? c.check(v.data) : null;
      if (v.success && !extra) {
        usage.latencyMs = Date.now() - started;
        usage.costUsd = estimateCost(c.model, usage.inputTokens, usage.outputTokens + (usage.thinkingTokens ?? 0));
        return { ok: true, data: v.data, usage, attempts };
      }
      lastCode = "INVALID_OUTPUT";
      if (invalidRetried) break;
      invalidRetried = true;
      note = extra ?? (v.success ? "invalid" : v.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    } catch (e) {
      const status = (e as { status?: number; statusCode?: number }).status ?? (e as { statusCode?: number }).statusCode;
      const name = (e as Error).name;
      detail = { status, message: redact(String((e as Error).message ?? e)) };
      const timedOut = name === "TimeoutError" || name === "AbortError" || Date.now() >= deadline;
      lastCode = timedOut ? "TIMEOUT" : "PROVIDER_ERROR";
      const transient = timedOut || status === undefined || status === 429 || (status >= 500 && status < 600);
      if (!timedOut) noteFailure();
      if (!transient || transientRetried || Date.now() + 500 >= deadline) break;
      transientRetried = true;
      await new Promise((r) => setTimeout(r, 500 + Math.floor(Math.random() * 1000)));
    }
  }
  if (Date.now() >= deadline && lastCode === "PROVIDER_ERROR") lastCode = "TIMEOUT";
  usage.latencyMs = Date.now() - started;
  usage.costUsd = estimateCost(c.model, usage.inputTokens, usage.outputTokens + (usage.thinkingTokens ?? 0));
  return { ok: false, code: lastCode, usage, attempts, ...(detail ? { detail } : {}) };
}
