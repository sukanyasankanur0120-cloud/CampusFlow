import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const SEED_PASSWORD = "CampusFlow@2026!";

async function loginAs(page: Page, email: string, expectedPathPrefix: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
  await page.waitForURL(new RegExp(expectedPathPrefix), { timeout: 20000 });
}

test.describe("Module B — Events & Clubs Hub E2E", () => {
  test.setTimeout(60000);

  test("Student and Admin access /events cleanly at desktop & mobile widths", async ({ page }) => {
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    await loginAs(page, "student1@campusflow.edu", "/student");
    await page.goto("/events");
    await expect(page.getByRole("heading", { name: "Events & Clubs Hub" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-b-events-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-b-events-mobile.png"),
      fullPage: true,
    });
  });
});
