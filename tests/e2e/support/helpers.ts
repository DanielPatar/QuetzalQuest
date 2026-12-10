import { expect, type Page, type APIRequestContext } from "@playwright/test";

export const FAKE = "http://127.0.0.1:54398";

export function uniqueEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
}

/** Magic-link sign-in through the GoTrue test double: request the link in the UI, then open it like the email would. */
export async function signIn(page: Page, request: APIRequestContext, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim tautan masuk" }).click();
  await expect(page.getByText(/Tautan masuk dan kode sudah dikirim/)).toBeVisible();
  const { link } = await (await request.get(`${FAKE}/__test/mailbox?email=${encodeURIComponent(email.toLowerCase())}`)).json();
  expect(link).toContain("/auth/callback?");
  await page.goto(link);
}

export async function onboard(page: Page, opts: { consent?: boolean } = {}) {
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Nama panggilan (opsional)").fill("Tester");
  if (opts.consent !== false) await page.getByLabel(/Saya setuju teks belajar saya diproses oleh AI/).check();
  await page.getByRole("button", { name: "Mulai belajar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function newUser(page: Page, request: APIRequestContext, tag: string, opts: { consent?: boolean } = {}) {
  const email = uniqueEmail(tag);
  await signIn(page, request, email);
  await onboard(page, opts);
  return email;
}

export async function setGemini(request: APIRequestContext, mode: "ok" | "fail" | "slow") {
  await request.post(`${FAKE}/__test/gemini`, { data: { mode } });
}

export async function writeJournal(page: Page, idText: string, enText: string) {
  await page.goto("/journal/new");
  await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);
  await page.getByLabel("Bahasa Indonesia").fill(idText);
  await page.getByLabel("Terjemahanmu (bahasa Inggris)").fill(enText);
  await expect(page.getByTestId("save-status")).toHaveText("Tersimpan", { timeout: 20_000 });
  return page.url().match(/journal\/([0-9a-f-]{36})/)![1];
}
