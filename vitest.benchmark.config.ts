import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

/**
 * Model benchmark (B-3, DESIGN §7.8). NOT part of `npm test`: it calls the real Gemini API with the
 * key from .env.local and is run only on purpose with `npm run benchmark`.
 */
const root = import.meta.dirname;
export default defineConfig({
  resolve: { alias: { "@": path.join(root, "src"), "server-only": path.join(root, "tests/support/server-only-stub.ts") } },
  test: {
    include: ["tests/benchmark/**/*.bench-run.ts"],
    environment: "node",
    testTimeout: 3 * 60 * 60 * 1000,
    env: loadEnv("development", root, ""),
    reporters: ["default"],
  },
});
