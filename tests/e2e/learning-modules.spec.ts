import { test, expect } from "@playwright/test";
import { newUser, setGemini, writeJournal } from "./support/helpers";

test.beforeEach(async ({ request }) => setGemini(request, "ok"));

test("vocabulary: save from evaluation, add manually, review a flashcard (VOC)", async ({ page, request }) => {
  await newUser(page, request, "vocab");
  await writeJournal(page, "Kemarin saya pergi ke pasar.", "I go to the market yesterday.");
  await page.getByRole("button", { name: "Evaluasi" }).click();
  await expect(page.getByRole("heading", { name: "Saran kosakata" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Simpan", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: /^(Disimpan|Sudah ada)/ })).toBeVisible({ timeout: 15_000 });

  await page.goto("/vocabulary");
  await expect(page.getByRole("main")).toContainText("market");
  await page.getByLabel("Kata atau frasa").fill("delighted");
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByRole("main")).toContainText("delighted", { timeout: 15_000 });

  await page.goto("/vocabulary/review");
  await page.getByRole("button", { name: /Balik kartu/ }).click();
  await page.getByRole("button", { name: /^4\./ }).click();
  await expect(page.getByRole("main")).not.toContainText("Error");
});

test("practice: generated session, answer ≥5, complete with a real score (PRAC)", async ({ page, request }) => {
  await newUser(page, request, "practice");
  await page.goto("/practice");
  await page.getByRole("button", { name: "Mulai latihan" }).click();
  await expect(page).toHaveURL(/\/practice\/session\//, { timeout: 30_000 });
  for (let n = 0; n < 5; n++) {
    await page.getByRole("radio", { name: "went" }).check();
    await page.getByRole("button", { name: "Periksa" }).click();
    await expect(page.getByText(`${n + 1} dijawab`)).toBeVisible({ timeout: 15_000 });
    if (n < 4) await page.getByRole("button", { name: "Berikutnya →" }).click();
  }
  await page.getByRole("button", { name: "Selesaikan sesi" }).click();
  await expect(page.getByText(/Sesi selesai\. Skor:/)).toBeVisible();
  await expect(page.getByText("100%")).toBeVisible();
});

test("tutor: grounded reply with a validated action link (TUT)", async ({ page, request }) => {
  await newUser(page, request, "tutor");
  await page.goto("/tutor");
  await page.getByLabel("Pesan untuk tutor").fill("Apa kelemahan terbesarku?");
  await page.getByRole("button", { name: "Kirim" }).click();
  await expect(page.getByText("Menurut data, kesalahan terbanyakmu ada di Simple Past.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "Latih Simple Past" })).toHaveAttribute("href", "/practice?skill=tense.simple_past");
});
