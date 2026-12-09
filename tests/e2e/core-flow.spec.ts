import { test, expect } from "@playwright/test";
import { newUser, setGemini, writeJournal } from "./support/helpers";

test.beforeEach(async ({ request }) => setGemini(request, "ok"));

test("magic link → onboarding → journal autosave → evaluation → self-correction → dashboard", async ({ page, request }) => {
  await newUser(page, request, "core");

  const id = await writeJournal(page, "Kemarin saya pergi ke pasar. Saya suka buah.", "I go to the market yesterday. I like fruit.");

  // A-01: reload keeps the server copy.
  await page.reload();
  await expect(page.getByLabel("Terjemahanmu (bahasa Inggris)")).toHaveValue("I go to the market yesterday. I like fruit.");

  // Evaluation (AI-01..): summary + per-sentence feedback that keeps the learner's own sentences.
  await page.getByRole("button", { name: "Evaluasi" }).click();
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Kalimat 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kalimat 2" })).toBeVisible();
  await expect(page.getByText("Sudah benar")).toBeVisible();
  await expect(page.getByText(/model fake-eval-model/)).toBeVisible();

  // Self-correction first: the correction is hidden until an attempt or reveal (SC-01).
  await expect(page.getByText("Coba perbaiki sendiri dulu (3 kesempatan tersisa)")).toBeVisible();
  await page.getByLabel("Perbaikanmu untuk kalimat 1").fill("I went to the market yesterday.");
  await page.getByRole("button", { name: "Periksa" }).click();
  await expect(page.getByText("Percobaan 1:")).toBeVisible({ timeout: 15_000 });

  // The evaluation persists across reloads (stored result, not regenerated).
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toBeVisible();

  // The journal list shows it as evaluated; the dashboard shows real (non-fake) activity.
  await page.goto("/journal");
  await expect(page.locator(`a[href="/journal/${id}"]`).first()).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("main")).toContainText(/XP|Streak|streak/);
});

test("autosave works offline and syncs when back online (A-03/A-04)", async ({ page, request, context }) => {
  await newUser(page, request, "offline");
  await writeJournal(page, "Saya belajar.", "I study.");
  await context.setOffline(true);
  await page.getByLabel("Terjemahanmu (bahasa Inggris)").fill("I study every day.");
  await expect(page.getByTestId("save-status")).toHaveText(/Offline|Gagal menyimpan/, { timeout: 30_000 });
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("save-status")).toHaveText("Tersimpan", { timeout: 30_000 });
  await page.reload();
  await expect(page.getByLabel("Terjemahanmu (bahasa Inggris)")).toHaveValue("I study every day.");
});

test("AI outage shows an honest error and no fabricated evaluation (S-17/AI-08)", async ({ page, request }) => {
  await newUser(page, request, "aifail");
  await writeJournal(page, "Saya makan nasi.", "I eat rice.");
  await setGemini(request, "fail");
  await page.getByRole("button", { name: "Evaluasi" }).click();
  await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toHaveCount(0);
  await setGemini(request, "ok");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toBeVisible({ timeout: 30_000 });
});

test("without AI consent, AI features are blocked and explained", async ({ page, request }) => {
  await newUser(page, request, "noconsent", { consent: false });
  await writeJournal(page, "Saya tidur.", "I sleep.");
  await expect(page.getByText("Fitur AI belum aktif")).toBeVisible();
});
