import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { newUser, writeJournal, setGemini } from "./support/helpers";

const PUBLIC = ["/", "/login", "/help/login", "/privacy", "/terms"];
const APP = ["/dashboard", "/journal", "/vocabulary", "/vocabulary/review", "/vocabulary/quiz", "/practice", "/tutor", "/progress",
  "/settings/profile", "/settings/preferences", "/settings/account", "/import"];

async function axe(page: import("@playwright/test").Page, path: string) {
  const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${path}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  return bad;
}

test("public pages: no serious/critical axe violations", async ({ page }) => {
  const all: string[] = [];
  for (const p of PUBLIC) { await page.goto(p); all.push(...(await axe(page, p))); }
  expect(all).toEqual([]);
});

test("app pages (light and dark): no serious/critical axe violations, and no dead internal links", async ({ page, request }) => {
  await setGemini(request, "ok");
  await newUser(page, request, "a11y");
  const id = await writeJournal(page, "Kemarin saya pergi ke pasar.", "I go to the market yesterday.");
  await page.getByRole("button", { name: "Evaluasi" }).click();
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toBeVisible({ timeout: 30_000 });
  const pages = [...APP, `/journal/${id}`];
  const all: string[] = [];
  const hrefs = new Set<string>();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const p of pages) {
      await page.goto(p);
      await expect(page.getByRole("main")).toBeVisible();
      all.push(...(await axe(page, `${p} [${scheme}]`)));
      if (scheme === "light") for (const h of await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) hrefs.add(h.split("#")[0]);
    }
  }
  expect(all).toEqual([]);
  const dead: string[] = [];
  for (const h of hrefs) {
    if (h.startsWith("/auth/") || h.startsWith("/api/")) continue;
    const r = await page.request.get(h, { maxRedirects: 5 });
    if (r.status() >= 400) dead.push(`${h} → ${r.status()}`);
  }
  expect(dead).toEqual([]);
  expect(hrefs.size).toBeGreaterThan(10);
});

test("gated Phase D/E features are not reachable (no placeholder pages)", async ({ page, request }) => {
  await newUser(page, request, "gated");
  for (const p of ["/speaking", "/achievements", "/calendar"]) {
    const r = await page.request.get(p);
    expect(r.status(), p).toBe(404);
  }
  await page.goto("/dashboard");
  await expect(page.locator("a[href='/speaking'], a[href='/achievements'], a[href='/calendar']")).toHaveCount(0);
});
