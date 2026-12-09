import { inject } from "vitest";

/** Test-only environment. All values are fake placeholders; nothing here is a real credential. */
export function setTestEnv(extra: Record<string, string> = {}) {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    DATABASE_URL: inject("databaseUrl" as never) as unknown as string,
    SUPABASE_SECRET_KEY: "sb_secret_test_only_value",
    CRON_SECRET: "test-only-cron-secret-0123456789abcdef",
    GEMINI_API_KEY: "test-only-gemini-key",
    GEMINI_MODEL_EVAL: "fake-eval-model",
    GEMINI_MODEL_LITE: "fake-lite-model",
    AI_DAILY_BUDGET_USD: "5",
    AI_PRICE_TABLE: JSON.stringify({ "fake-eval-model": { input_per_m: 1, output_per_m: 4 }, "fake-lite-model": { input_per_m: 0.3, output_per_m: 2.5 } }),
    LOG_HASH_SALT: "test-only-salt-0123456789",
    ...extra,
  });
}
