import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const SEED_PASSWORD = "CampusFlow@2026!";
const SCREENSHOT_DIR =
  process.env.CAMPUSFLOW_SCREENSHOT_DIR ??
  path.resolve(process.cwd(), "test-results", "role-screenshots");

async function loginAs(page: Page, email: string, expectedUrl: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
  await page.waitForURL(expectedUrl, { timeout: 25000 });
}

test.describe("Role Portals, Cross-Role Blocking & Responsive Visual Verification", () => {
  test.setTimeout(120000);

  test("verifies all 4 roles at desktop & mobile widths and cross-role blocking", async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    const roles = [
      {
        key: "student",
        email: "student1@campusflow.edu",
        home: /\/student$/,
        blockedPath: "/admin",
        extraPath: "/student/report",
      },
      {
        key: "faculty",
        email: "faculty.cse@campusflow.edu",
        home: /\/faculty$/,
        blockedPath: "/staff",
        extraPath: "/faculty/complaints",
      },
      {
        key: "staff",
        email: "staff.it@campusflow.edu",
        home: /\/staff$/,
        blockedPath: "/admin",
        extraPath: "/staff/tasks",
      },
      {
        key: "admin",
        email: "admin@campusflow.edu",
        home: /\/admin$/,
        blockedPath: "/student",
        extraPath: "/admin/qr",
      },
    ];

    for (const r of roles) {
      // Desktop viewport (1280x800)
      await page.setViewportSize({ width: 1280, height: 800 });
      await loginAs(page, r.email, r.home);
      await page.waitForLoadState("networkidle");
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${r.key}-desktop.png`),
        fullPage: false,
      });

      // Verify secondary key route renders cleanly
      await page.goto(r.extraPath);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("h1").first()).toBeVisible();

      // Verify cross-role blocking redirects to /access-denied
      await page.goto(r.blockedPath);
      await expect(page).toHaveURL(/\/access-denied/);
      await expect(page.getByText(/Restricted Workspace/i)).toBeVisible();

      // Mobile viewport (390x844) on role home
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/${r.key}`);
      await page.waitForLoadState("networkidle");
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflowPx).toBeLessThanOrEqual(4);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${r.key}-mobile.png`),
        fullPage: false,
      });
    }

    expect(consoleErrors).toEqual([]);
  });
});
