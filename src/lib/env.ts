import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once (DESIGN §12.2). Values are never logged.
 * There are deliberately no defaults for models or secrets: a missing value fails fast.
 */
const priceTable = z.record(
  z.string().min(1),
  z.object({ input_per_m: z.number().nonnegative(), output_per_m: z.number().nonnegative() }).strict(),
);

const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  NEXT_PUBLIC_SITE_URL: z.url(),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL"),
  SUPABASE_SECRET_KEY: z.string().min(10),
  CRON_SECRET: z.string().min(32, "use at least 32 random characters"),
  GEMINI_API_KEY: z.string().min(10),
  GEMINI_MODEL_EVAL: z.string().regex(/^[a-z0-9.\-]+$/),
  GEMINI_MODEL_LITE: z.string().regex(/^[a-z0-9.\-]+$/),
  GEMINI_BASE_URL: z.url().optional(),
  // Thinking depth for every AI call. "provider-default" sends nothing (the model's own default, which was
  // ~20-45 s per call on Flash models in the 2026-12-10 benchmark preflight). Applied default: low.
  GEMINI_THINKING_LEVEL: z.enum(["minimal", "low", "medium", "high", "provider-default"]).default("low"),
  AI_DAILY_BUDGET_USD: z.coerce.number().positive(),
  AI_PRICE_TABLE: z.string().transform((s, ctx) => {
    try {
      return priceTable.parse(JSON.parse(s));
    } catch {
      ctx.addIssue({ code: "custom", message: "must be JSON {model:{input_per_m,output_per_m}}" });
      return z.NEVER;
    }
  }),
  RATE_LIMITS: z.string().optional(),
  LOG_HASH_SALT: z.string().min(16),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(20).default(3),
});

export type ServerEnv = z.infer<typeof serverSchema>;
let cached: ServerEnv | null = null;

export class EnvError extends Error {}

/** Returns the names of invalid/missing variables only, never their values. */
export function validateEnv(source: NodeJS.ProcessEnv = process.env): { ok: true; env: ServerEnv } | { ok: false; problems: string[] } {
  const parsed = serverSchema.safeParse(source);
  if (parsed.success) return { ok: true, env: parsed.data };
  return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
}

export function env(): ServerEnv {
  if (cached) return cached;
  const r = validateEnv();
  if (!r.ok) throw new EnvError(`Invalid server environment:\n- ${r.problems.join("\n- ")}`);
  cached = r.env;
  return cached;
}

export function resetEnvCacheForTests() {
  cached = null;
}
