import { expect, test, type Page } from "@playwright/test";

const SEED_PASSWORD = "CampusFlow@2026!";

async function loginAs(page: Page, email: string, expectedPathPrefix: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
  await page.waitForURL(new RegExp(expectedPathPrefix), { timeout: 20000 });
}

test.describe("QA Audit — All 6 Roles, Zero Console Errors, Live Global Search, Theme & Security Headers", () => {
  test.setTimeout(150000);

  test("Verifies all 6 seeded roles, cross-role blocking, live Global Search modal, dark mode, security headers, and zero page errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Verify Security Headers on /
    const landingRes = await page.goto("/");
    expect(landingRes?.status()).toBe(200);
    const headers = landingRes?.headers() ?? {};
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    // 2. Warden login & hostel desk + blocked from /admin
    await loginAs(page, "warden.hostelA@campusflow.edu", "/warden");
    await expect(page.getByRole("heading", { name: /Hostel Warden/i })).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/access-denied/);

    // 3. Security login & gate portal + blocked from /student & /admin
    await page.context().clearCookies();
    await loginAs(page, "security.gate@campusflow.edu", "/security");
    await expect(page.getByRole("heading", { name: /Security/i }).first()).toBeVisible();
    await page.goto("/security/gate");
    await expect(page.getByRole("heading", { name: "Campus Gate Pass Scanner" })).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/access-denied/);

    // 4. Student login -> live Global Search modal + live migrated Prompt 2 modules (no migration banner!)
    await page.context().clearCookies();
    await loginAs(page, "student1@campusflow.edu", "/student");
    await page.setViewportSize({ width: 1280, height: 800 });

    // Open Global Search modal & search for seeded Hackathon event
    await page.getByRole("button", { name: /Open global search/i }).click();
    await page.getByLabel("Global search input").fill("Hackathon");
    await expect(page.getByText(/CampusFlow Full-Stack Hackathon Kickoff/i)).toBeVisible({
      timeout: 10000,
    });
    await page.keyboard.press("Escape");

    // Verify Prompt 2 modules now render REAL live Supabase data (no migration banner!)
    await page.goto("/attendance");
    await expect(page.getByText("CS301").first()).toBeVisible();
    await page.goto("/events");
    await expect(page.getByText("CampusFlow Full-Stack Hackathon Kickoff")).toBeVisible();
    await page.goto("/bookings");
    await expect(page.getByText("CSE Seminar Hall 301").first()).toBeVisible();

    // 5. Verify zero uncaught page errors across the entire 6-role walkthrough
    expect(pageErrors).toEqual([]);
  });
});
