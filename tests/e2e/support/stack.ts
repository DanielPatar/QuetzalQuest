/**
 * E2E TEST STACK (test-only). Starts:
 *   1. embedded PostgreSQL 17 + Supabase shim + the real migrations,
 *   2. one HTTP server that is a TEST DOUBLE of Supabase Auth (GoTrue: magic link OTP + PKCE, /user, admin)
 *      and of the Gemini Interactions endpoint (deterministic defaultResponder),
 *   3. `next start` against them.
 * No real credentials are used; every secret below is a fake placeholder.
 * Run by Playwright's webServer: `node tests/e2e/support/stack.ts`.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import pg from "pg";
import { startTestDatabase } from "../../support/db-harness.ts";
import { defaultResponder, type Responder } from "../../support/fake-gemini.ts";

export const PORTS = { db: 54341, fake: 54398, app: 3100 };
const FAKE = `http://127.0.0.1:${PORTS.fake}`;
const SITE = `http://localhost:${PORTS.app}`;
const JWT_SECRET = "test-only-jwt-secret";
const SECRET_KEY = "sb_secret_test_only_value";

const db = await startTestDatabase(PORTS.db);
const pool = new pg.Pool({ connectionString: db.url, max: 2 });

// ---------- fake GoTrue ----------
type Pending = { email: string; challenge: string; redirectTo: string };
const pendingCodes = new Map<string, Pending>();
const mailbox = new Map<string, string>(); // email -> latest magic link
const otpCodes = new Map<string, string>(); // email -> latest 6-digit code
const refreshTokens = new Map<string, string>(); // token -> user id
let geminiMode: "ok" | "fail" | "slow" = "ok";
let geminiCalls = 0;

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
function sign(payload: Record<string, unknown>) {
  const h = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64url(JSON.stringify(payload));
  return `${h}.${p}.${b64url(createHmac("sha256", JWT_SECRET).update(`${h}.${p}`).digest())}`;
}
function verify(token: string): Record<string, unknown> | null {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  if (b64url(createHmac("sha256", JWT_SECRET).update(`${h}.${p}`).digest()) !== s) return null;
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  return claims.exp * 1000 > Date.now() ? claims : null;
}
async function userRow(id: string) {
  const r = await pool.query("select id, email, created_at from auth.users where id=$1", [id]);
  return r.rows[0] ?? null;
}
function userJson(u: { id: string; email: string; created_at: Date }) {
  return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.created_at, created_at: u.created_at,
    last_sign_in_at: new Date().toISOString(), app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [] };
}
async function session(u: { id: string; email: string; created_at: Date }) {
  const now = Math.floor(Date.now() / 1000);
  const refresh = randomUUID();
  refreshTokens.set(refresh, u.id);
  return { access_token: sign({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600, session_id: randomUUID() }),
    token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: userJson(u) };
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const t = Buffer.concat(chunks).toString();
  return t ? JSON.parse(t) : {};
}
function send(res: ServerResponse, status: number, data?: unknown) {
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": SITE, "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS" });
  res.end(data === undefined ? "" : JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", FAKE);
    const path = url.pathname;
    if (req.method === "OPTIONS") return send(res, 204);

    // --- test control ---
    if (path === "/__test/mailbox") {
      const e = url.searchParams.get("email") ?? "";
      return send(res, 200, { link: mailbox.get(e) ?? null, code: otpCodes.get(e) ?? null });
    }
    if (path === "/__test/gemini") {
      if (req.method === "POST") geminiMode = (await body(req)).mode as typeof geminiMode;
      return send(res, 200, { mode: geminiMode, calls: geminiCalls });
    }

    // --- Gemini Interactions double ---
    if (req.method === "POST" && /\/interactions$/.test(path)) {
      geminiCalls++;
      const b = await body(req);
      if (geminiMode === "fail") return send(res, 503, { error: { code: 503, message: "fake outage" } });
      if (geminiMode === "slow") await new Promise((r) => setTimeout(r, 4000));
      const env = JSON.parse(String(b.input)) as { data: Record<string, unknown> };
      const r = (defaultResponder as Responder)(b, env.data);
      if (r.status && r.status >= 400) return send(res, r.status, { error: { code: r.status, message: "fake" } });
      return send(res, 200, { id: "fake", status: "completed", output_text: r.raw ?? JSON.stringify(r.output), usage: { total_input_tokens: 1000, total_output_tokens: 500 } });
    }

    // --- GoTrue double ---
    if (path === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [] });
    if (path === "/auth/v1/otp" && req.method === "POST") {
      const b = await body(req);
      const email = String(b.email).toLowerCase();
      const code = randomUUID();
      const redirectTo = url.searchParams.get("redirect_to") ?? `${SITE}/auth/callback`;
      pendingCodes.set(code, { email, challenge: String(b.code_challenge ?? ""), redirectTo });
      mailbox.set(email, `${redirectTo}${redirectTo.includes("?") ? "&" : "?"}code=${code}`);
      otpCodes.set(email, String(Math.floor(100000 + Math.random() * 900000)));
      return send(res, 200, {});
    }
    if (path === "/auth/v1/token" && req.method === "POST") {
      const b = await body(req);
      const grant = url.searchParams.get("grant_type");
      if (grant === "pkce") {
        const p = pendingCodes.get(String(b.auth_code));
        if (!p) return send(res, 400, { error_code: "flow_state_not_found", msg: "invalid flow state" });
        const challenge = createHash("sha256").update(String(b.code_verifier)).digest("base64url");
        if (p.challenge && challenge !== p.challenge) return send(res, 400, { error_code: "bad_code_verifier", msg: "code challenge does not match" });
        pendingCodes.delete(String(b.auth_code));
        const r = await pool.query("insert into auth.users (email) values ($1) on conflict (email) do update set email=excluded.email returning id, email, created_at", [p.email]);
        return send(res, 200, await session(r.rows[0]));
      }
      if (grant === "refresh_token") {
        const id = refreshTokens.get(String(b.refresh_token));
        const u = id ? await userRow(id) : null;
        if (!u) return send(res, 400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
        refreshTokens.delete(String(b.refresh_token));
        return send(res, 200, await session(u));
      }
      return send(res, 400, { msg: "unsupported grant" });
    }
    if (path === "/auth/v1/verify" && req.method === "POST") {
      const b = await body(req);
      const email = String(b.email ?? "").toLowerCase();
      if (b.type !== "email" || !otpCodes.has(email) || otpCodes.get(email) !== String(b.token)) {
        return send(res, 403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      }
      otpCodes.delete(email);
      const r = await pool.query("insert into auth.users (email) values ($1) on conflict (email) do update set email=excluded.email returning id, email, created_at", [email]);
      return send(res, 200, await session(r.rows[0]));
    }
    if (path === "/auth/v1/user" && req.method === "GET") {
      const claims = verify(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
      const u = claims ? await userRow(String(claims.sub)) : null;
      return u ? send(res, 200, userJson(u)) : send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    }
    if (path === "/auth/v1/logout") return send(res, 204);
    const admin = /^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/.exec(path);
    if (admin) {
      if (req.headers.apikey !== SECRET_KEY || req.headers.authorization !== `Bearer ${SECRET_KEY}`) return send(res, 401, { msg: "unauthorized" });
      const u = await userRow(admin[1]);
      if (!u) return send(res, 404, { code: 404, error_code: "user_not_found", msg: "User not found" });
      if (req.method === "DELETE") { await pool.query("delete from auth.users where id=$1", [admin[1]]); return send(res, 200, {}); }
      return send(res, 200, userJson(u));
    }
    send(res, 404, { msg: `fake: no route ${req.method} ${path}` });
  } catch (e) {
    send(res, 500, { msg: String(e) });
  }
});
await new Promise<void>((r) => server.listen(PORTS.fake, "127.0.0.1", r));

// ---------- the app ----------
const appEnv = {
  ...process.env,
  NODE_ENV: "production" as const,
  PORT: String(PORTS.app),
  NEXT_PUBLIC_SUPABASE_URL: FAKE,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
  NEXT_PUBLIC_SITE_URL: SITE,
  DATABASE_URL: db.url,
  SUPABASE_SECRET_KEY: SECRET_KEY,
  CRON_SECRET: "test-only-cron-secret-0123456789abcdef",
  GEMINI_API_KEY: "test-only-gemini-key",
  GEMINI_MODEL_EVAL: "fake-eval-model",
  GEMINI_MODEL_LITE: "fake-lite-model",
  GEMINI_BASE_URL: FAKE,
  AI_DAILY_BUDGET_USD: "5",
  AI_PRICE_TABLE: JSON.stringify({ "fake-eval-model": { input_per_m: 1, output_per_m: 4 }, "fake-lite-model": { input_per_m: 0.3, output_per_m: 2.5 } }),
  LOG_HASH_SALT: "test-only-salt-0123456789",
};
const app = spawn("npx", ["next", "start", "-p", String(PORTS.app)], { env: appEnv, stdio: "inherit" });
const stop = async () => { app.kill("SIGTERM"); server.close(); await pool.end(); await db.stop(); process.exit(0); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
app.on("exit", (c) => { console.error(`next exited ${c}`); void stop(); });
