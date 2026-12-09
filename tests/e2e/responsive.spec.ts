import { test, expect } from "@playwright/test";
import { newUser, writeJournal } from "./support/helpers";

// Runs in the "mobile" project (Pixel 7 viewport). Checks for horizontal overflow and the mobile tab bar.
test("mobile: no horizontal overflow and bottom navigation works", async ({ page, request }) => {
  await newUser(page, request, "mobile");
  await writeJournal(page, "Saya senang.", "I am happy.");
  for (const p of ["/", "/dashboard", "/journal", "/vocabulary", "/practice", "/tutor", "/progress", "/settings/profile"]) {
    await page.goto(p);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, p).toBeLessThanOrEqual(1);
  }
  await page.goto("/dashboard");
  const tabs = page.getByRole("navigation", { name: "Navigasi bawah" });
  await expect(tabs).toBeVisible();
  await tabs.getByRole("link", { name: /Jurnal/ }).click();
  await expect(page).toHaveURL(/\/journal/);
});
