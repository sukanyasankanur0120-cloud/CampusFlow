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

test.describe("Prompt 3 — Community Modules G–L, RAG Assistant, Campus Pulse & Global Search", () => {
  test.setTimeout(120000);

  test("Student accesses Modules G–L & Assistant (with refusal on unknown query), and is blocked from /pulse", async ({
    page,
  }) => {
    const screenshotDir = path.resolve(process.cwd(), "test-results", "screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });

    await loginAs(page, "student1@campusflow.edu", "/student");

    // Module G: Lost & Found
    await page.goto("/lost-found");
    await expect(page.getByRole("heading", { name: "Lost & Found" })).toBeVisible();

    // Module H: Marketplace
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { name: "Campus Marketplace" })).toBeVisible();

    // Module I: Carpool
    await page.goto("/carpool");
    await expect(page.getByRole("heading", { name: "Ride & Carpool Board" })).toBeVisible();

    // Module J: Polls & Anonymous Suggestion Box
    await page.goto("/polls");
    await expect(page.getByRole("heading", { name: "Polls & Anonymous Suggestion Box" })).toBeVisible();

    // Module K: Study Resources
    await page.goto("/resources");
    await expect(page.getByRole("heading", { name: "Study Resources Hub" })).toBeVisible();

    // Module L: Opportunities
    await page.goto("/opportunities");
    await expect(page.getByRole("heading", { name: "Opportunities Board" })).toBeVisible();

    // Part 3: Daily Digest & CampusFlow Assistant + Refusal when no source exists
    await page.goto("/assistant");
    await expect(
      page.getByRole("heading", { name: "Daily Digest & CampusFlow Assistant" })
    ).toBeVisible();
    await page.getByLabel("Ask CampusFlow Assistant").fill("What is the Mars shuttle schedule?");
    await page.locator("form button[type='submit']").last().click();
    await expect(page.getByText(/I don't know based on the available campus circulars/i)).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: path.join(screenshotDir, "prompt3-assistant-desktop.png"),
      fullPage: true,
    });

    // Part 7: Permission-aware Global Search API
    const searchRes = await page.request.get("/api/search?q=CF-");
    expect(searchRes.status()).toBe(200);
    const searchJson = (await searchRes.json()) as { results: unknown[] };
    expect(Array.isArray(searchJson.results)).toBe(true);

    // Part 5: Student must be blocked from /pulse
    await page.goto("/pulse");
    await expect(page).toHaveURL(/\/access-denied/);

    // Admin accesses /pulse cleanly
    await page.context().clearCookies();
    await loginAs(page, "admin@campusflow.edu", "/admin");
    await page.goto("/pulse");
    await expect(
      page.getByRole("heading", { name: "Campus Pulse — Cross-Module Overview" })
    ).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "prompt3-campus-pulse-admin.png"),
      fullPage: true,
    });
  });
});
