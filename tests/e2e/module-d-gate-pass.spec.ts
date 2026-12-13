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

test.describe("Module D — Permissions & QR Gate Pass E2E", () => {
  test.setTimeout(60000);

  test("Student accesses /gate-pass cleanly at desktop & mobile widths", async ({ page }) => {
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    await loginAs(page, "student1@campusflow.edu", "/student");
    await page.goto("/gate-pass");
    await expect(page.getByRole("heading", { name: "Permissions & QR Gate Pass" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-d-gate-pass-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-d-gate-pass-mobile.png"),
      fullPage: true,
    });
  });
});
