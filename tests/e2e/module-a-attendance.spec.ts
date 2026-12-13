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

test.describe("Module A — QR Attendance E2E", () => {
  test.setTimeout(90000);

  test("Faculty and Student access /attendance cleanly and Staff is blocked", async ({ page }) => {
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    // 1. Faculty view
    await loginAs(page, "faculty.cse@campusflow.edu", "/faculty");
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "QR Attendance" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-a-attendance-faculty-desktop.png"),
      fullPage: true,
    });

    // 2. Student view (mobile)
    await page.context().clearCookies();
    await loginAs(page, "student1@campusflow.edu", "/student");
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "QR Attendance" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(screenshotDir, "module-a-attendance-student-mobile.png"),
      fullPage: true,
    });

    // 3. Staff role must be blocked from /attendance
    await page.context().clearCookies();
    await loginAs(page, "staff.maint@campusflow.edu", "/staff");
    await page.goto("/attendance");
    await expect(page).toHaveURL(/\/access-denied/);
  });
});
