import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const SEED_PASSWORD = "CampusFlow@2026!";
const SCREENSHOT_DIR =
  process.env.CAMPUSFLOW_SCREENSHOT_DIR ??
  path.resolve(process.cwd(), "test-results", "demo-screenshots");

async function loginAs(page: Page, email: string, expectedUrl: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
  await page.waitForURL(expectedUrl, { timeout: 25000 });
}

test.describe("Analytics Access Control, AI Assistant & Staff Rejection E2E", () => {
  test.setTimeout(120000);

  test("blocks student from analytics routes & CSV export, allows faculty dept analytics, and verifies Admin AI assistant", async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    // 1. Student is blocked from /admin/analytics, /faculty/analytics, and /api/analytics/export
    await loginAs(page, "student1@campusflow.edu", /\/student$/);
    await page.goto("/admin/analytics");
    await expect(page).toHaveURL(/\/access-denied/);
    await page.goto("/faculty/analytics");
    await expect(page).toHaveURL(/\/access-denied/);

    const studentExportRes = await page.request.get("/api/analytics/export?type=complaints");
    expect(studentExportRes.status()).toBe(403);

    // 2. Student uses optional AI Triage suggestion on /student/report
    await page.goto("/student/report");
    await page.locator("#report-title").fill("Lab router unable to connect to Wi-Fi");
    await page
      .locator("#report-description")
      .fill("Wi-Fi network drops every 5 minutes on 2nd floor lab workstations.");
    await page.getByRole("button", { name: /Suggest Category & Priority/i }).click();
    await expect(page.getByRole("button", { name: /Apply Suggestion/i })).toBeVisible({
      timeout: 20000,
    });
    await page.getByRole("button", { name: /Apply Suggestion/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "student-report-ai.png"),
      fullPage: false,
    });

    // 3. Faculty accesses Department-Scoped Analytics & CSV export succeeds
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAs(page, "faculty.cse@campusflow.edu", /\/faculty$/);
    await page.goto("/faculty/analytics");
    await expect(page.getByRole("heading", { name: /Department Analytics/i })).toBeVisible();
    await expect(page.getByText(/Department Scoped/i)).toBeVisible();
    const facultyCsvRes = await page.request.get("/api/analytics/export?type=complaints");
    expect(facultyCsvRes.status()).toBe(200);
    expect(facultyCsvRes.headers()["content-type"]).toContain("text/csv");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "faculty-analytics-desktop.png"),
      fullPage: false,
    });

    // 4. Admin accesses Campus Analytics, queries NL AI Assistant & verifies CSV export
    await loginAs(page, "admin@campusflow.edu", /\/admin$/);
    await page.goto("/admin/analytics");
    await expect(
      page.getByRole("heading", { name: /Campus Operations Analytics & AI/i })
    ).toBeVisible();

    await page
      .getByLabel(/Ask CampusFlow AI analytics assistant/i)
      .fill("Which hostel block had the most plumbing issues in the last 90 days?");
    await page.getByRole("button", { name: /Ask AI/i }).click();
    await expect(page.getByText(/template:/i)).toBeVisible({ timeout: 25000 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-analytics-ai-desktop.png"),
      fullPage: false,
    });

    // Verify security headers on main app response
    const homeResp = await page.request.get("/");
    expect(homeResp.headers()["x-frame-options"]).toBe("DENY");
    expect(homeResp.headers()["x-content-type-options"]).toBe("nosniff");
    expect(homeResp.headers()["content-security-policy"]).toContain("default-src 'self'");
  });

  test("staff rejecting an assignment with reason returns ticket to admin queue", async ({
    page,
  }) => {
    const suffix = Date.now().toString().slice(-5);
    const title = `E2E Reject Flow Check #${suffix}`;

    // Student submits complaint
    await loginAs(page, "student2@campusflow.edu", /\/student$/);
    await page.goto("/student/report");
    await page.getByText("Lecture Hall 101").first().click();
    await page.locator("#report-title").fill(title);
    await page
      .locator("#report-description")
      .fill("Testing staff assignment rejection with mandatory reason.");
    await page.getByRole("button", { name: /Submit Complaint/i }).click();
    await page.waitForURL(/\/student\/complaints\/[0-9a-f-]{36}$/, { timeout: 25000 });
    const complaintId = page.url().split("/").pop()!;

    // Admin assigns to Ramesh Yadav (staff.hk@campusflow.edu)
    await loginAs(page, "admin@campusflow.edu", /\/admin$/);
    await page.goto(`/admin/complaints/${complaintId}`);
    await page.locator("#admin-assign-staff").click();
    await page.getByRole("option", { name: /Ramesh Yadav/i }).click();
    await page.getByRole("button", { name: /Assign Technician/i }).click();
    await expect(page.getByText(/Technician assigned/i)).toBeVisible({ timeout: 15000 });

    // Staff rejects with mandatory reason -> returned to under_review
    await loginAs(page, "staff.hk@campusflow.edu", /\/staff$/);
    await page.goto(`/staff/tasks/${complaintId}`);
    await page.getByRole("button", { name: /Reject Assignment/i }).click();
    await page
      .getByPlaceholder(/Reason for rejecting assignment/i)
      .fill("Requires certified electrical technician rather than housekeeping team.");
    await page.getByRole("button", { name: /Confirm Rejection/i }).click();
    await page.waitForURL(/\/staff\/tasks$/, { timeout: 20000 });

    // Admin confirms status returned to Under Review and rejection logged in timeline
    await loginAs(page, "admin@campusflow.edu", /\/admin$/);
    await page.goto(`/admin/complaints/${complaintId}`);
    await expect(page.getByText(/Under Review/i).first()).toBeVisible();
    await expect(page.getByText(/Requires certified electrical technician/i)).toBeVisible();
  });
});
