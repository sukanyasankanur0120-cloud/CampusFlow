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

test.describe("Module F — Emergency SOS E2E", () => {
  test.setTimeout(60000);

  test("Student sees topbar SOS hold button, privacy notice, and /sos dispatch page", async ({ page }) => {
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    await loginAs(page, "student1@campusflow.edu", "/student");
    // Topbar SOS trigger button must be visible in AppShell for students
    await expect(page.getByRole("button", { name: /Open Emergency SOS trigger/i })).toBeVisible();
    await page.getByRole("button", { name: /Open Emergency SOS trigger/i }).click();
    await expect(page.getByText(/Location Privacy Notice/i)).toBeVisible();
    await expect(page.getByText(/HOLD FOR 2 SECONDS TO TRIGGER SOS/i)).toBeVisible();

    await page.goto("/sos");
    await expect(page.getByRole("heading", { name: "Emergency SOS Dispatch" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-f-sos-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-f-sos-mobile.png"),
      fullPage: true,
    });
  });
});
