import { test, expect } from "@playwright/test";
import { newUser, writeJournal, setGemini, uniqueEmail, FAKE } from "./support/helpers";

test("user B cannot read, change or delete user A's journal over HTTP (S-09/S-10)", async ({ browser, request }) => {
  await setGemini(request, "ok");
  const a = await browser.newContext();
  const pa = await a.newPage();
  await newUser(pa, request, "alice");
  const id = await writeJournal(pa, "Rahasia Alice.", "Alice secret text.");

  const b = await browser.newContext();
  const pb = await b.newPage();
  await newUser(pb, request, "bob");
  const get = await pb.request.get(`/api/journals/${id}`);
  expect(get.status()).toBe(404);
  const del = await pb.request.delete(`/api/journals/${id}`, { headers: { origin: "http://localhost:3100" } });
  expect(del.status()).toBe(404);
  const ev = await pb.request.post(`/api/journals/${id}/evaluate`, { headers: { origin: "http://localhost:3100", "content-type": "application/json" }, data: { request_id: crypto.randomUUID() } });
  expect(ev.status()).toBe(404);
  await pb.goto(`/journal/${id}`);
  await expect(pb.getByText("Alice secret text.")).toHaveCount(0);

  // A still has it.
  await pa.reload();
  await expect(pa.getByLabel("Terjemahanmu (bahasa Inggris)")).toHaveValue("Alice secret text.");
  await a.close(); await b.close();
});

test("anonymous API calls get 401 and app pages redirect to login", async ({ page }) => {
  const r = await page.request.get("/api/me/export");
  expect(r.status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
});

test("cross-site writes are rejected (S-18)", async ({ page, request }) => {
  await newUser(page, request, "csrf");
  const r = await page.request.post("/api/journals", { headers: { origin: "https://evil.example", "content-type": "application/json" }, data: { id: crypto.randomUUID(), title: "x", idText: "a", enText: "b" } });
  expect(r.status()).toBe(403);
});

test("stored learner text is rendered as text, never executed (S-19)", async ({ page, request }) => {
  await newUser(page, request, "xss");
  const payload = `<img src=x onerror="window.__xss=1">`;
  const id = await writeJournal(page, payload, `I write ${payload} here.`);
  await page.goto("/journal");
  await page.goto(`/journal/${id}`);
  await expect(page.getByLabel("Bahasa Indonesia")).toHaveValue(payload);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test("security headers and per-request CSP nonce are present", async ({ page }) => {
  const r1 = await page.request.get("/");
  const r2 = await page.request.get("/");
  const csp1 = r1.headers()["content-security-policy"];
  expect(csp1).toContain("script-src 'self' 'nonce-");
  expect(csp1).toContain("frame-ancestors 'none'");
  expect(csp1).not.toEqual(r2.headers()["content-security-policy"]);
  expect(r1.headers()["x-content-type-options"]).toBe("nosniff");
  expect(r1.headers()["referrer-policy"]).toBeTruthy();
});

test("health endpoint reports status without leaking configuration", async ({ page }) => {
  const r = await page.request.get("/api/health");
  expect(r.status()).toBe(200);
  const text = await r.text();
  expect(text).not.toMatch(/sb_secret|test-only|postgres:\/\//);
});

test("sign in with the one-time code from the email (scanner-proof, any device)", async ({ page, request }) => {
  const email = uniqueEmail("otp");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim tautan masuk" }).click();
  await expect(page.getByLabel("Kode dari email")).toBeVisible();
  await page.getByLabel("Kode dari email").fill("000000");
  await page.getByRole("button", { name: "Masuk dengan kode" }).click();
  await expect(page.getByText("Kode salah atau sudah kedaluwarsa")).toBeVisible();
  const { code } = await (await request.get(`${FAKE}/__test/mailbox?email=${encodeURIComponent(email)}`)).json();
  await page.getByLabel("Kode dari email").fill(code);
  await page.getByRole("button", { name: "Masuk dengan kode" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
});
