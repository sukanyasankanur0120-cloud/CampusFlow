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

test.describe("Unified Platform Core — Digital ID, Offline & Anonymous Reporting", () => {
  test.setTimeout(90000);

  test("Student opens /id, Staff verifies live signed token & rejects tampered token", async ({
    page,
  }) => {
    // 1. Student logs in and opens /id
    await loginAs(page, "student1@campusflow.edu", "/student");
    await page.goto("/id");
    await expect(page.getByRole("heading", { name: "Digital Campus ID" })).toBeVisible();
    await expect(page.getByText("Aarav Sharma").first()).toBeVisible();
    await expect(page.getByText("23CSE001").first()).toBeVisible();

    // Capture desktop + mobile screenshots of Digital Campus ID
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: path.join(screenshotDir, "digital-id-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(screenshotDir, "digital-id-mobile.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 800 });

    // Extract the signed cfid1.* token from the Copy Token button attribute
    const tokenText = await page
      .getByRole("button", { name: /Copy Token/i })
      .getAttribute("data-campus-id-token");
    expect(tokenText).toMatch(/^cfid1\./);

    // 2. Also verify Anonymous Reporting toggle is visible on /student/report
    await page.goto("/student/report");
    await expect(page.getByText(/Submit anonymously/i)).toBeVisible();

    // 3. Log in as Staff and verify the student's live token via /id verifier UI
    await page.context().clearCookies();
    await loginAs(page, "staff.maint@campusflow.edu", "/staff");
    await page.goto("/id");
    await expect(page.getByLabel("Campus ID token")).toBeVisible();

    const tokenInput = page.getByLabel("Campus ID token");
    await tokenInput.fill(tokenText!.trim());
    await page.getByRole("button", { name: /^Verify$/ }).click();
    await expect(page.getByText(/Valid Active Campus Member/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Aarav Sharma/i).first()).toBeVisible();

    // 4. Tampered token must be rejected
    await tokenInput.fill(`${tokenText!.trim().slice(0, -4)}XXXX`);
    await page.getByRole("button", { name: /^Verify$/ }).click();
    await expect(page.getByText(/Verification Failed/i)).toBeVisible({ timeout: 15000 });
  });

  test("PWA /offline fallback page renders cleanly", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.getByText(/You are offline/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Try again/i })).toBeVisible();
  });
});
