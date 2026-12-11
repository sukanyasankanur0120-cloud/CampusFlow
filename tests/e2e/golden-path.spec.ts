import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const SEED_PASSWORD = "CampusFlow@2026!";

// Minimal valid 1x1 PNG buffer for real resolution proof photo upload
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

async function loginAs(page: Page, email: string, expectedPathPrefix: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
  await page.waitForURL(new RegExp(expectedPathPrefix), { timeout: 20000 });
}

async function logout(page: Page) {
  await page.context().clearCookies();
}

test.describe("CampusFlow Core Workflow — Golden Path E2E", () => {
  test.setTimeout(120000);

  test("Student reports via QR link -> Admin assigns -> Staff accepts & resolves with photo -> Student verifies & rates", async ({
    page,
  }) => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const issueTitle = `E2E QR Projector Signal Drop #${uniqueSuffix}`;
    const proofFilePath = path.resolve(
      process.cwd(),
      "test-results",
      `proof-${uniqueSuffix}.png`
    );
    fs.mkdirSync(path.dirname(proofFilePath), { recursive: true });
    fs.writeFileSync(proofFilePath, Buffer.from(TINY_PNG_BASE64, "base64"));

    try {
      // 1. Unauthenticated visitor hits QR link -> redirected to login with redirect=/r/cf-qr-ab1-f2-lab01
      await page.goto("/r/cf-qr-ab1-f2-lab01");
      await expect(page).toHaveURL(/\/login\?redirect=/);

      // 2. Student logs in -> bounced back via /r/... -> /student/report?location=...&qr=...
      await page.locator("#login-email").fill("student1@campusflow.edu");
      await page.locator("#login-password").fill(SEED_PASSWORD);
      await page.getByRole("button", { name: /Sign in to CampusFlow/i }).click();
      await page.waitForURL(/\/student\/report\?location=/, { timeout: 25000 });
      await expect(page.getByText(/Pre-filled via QR/i)).toBeVisible();
      await expect(page.getByText(/AI & Systems Lab/i)).toBeVisible();

      // Fill title & description and submit
      await page.locator("#report-title").fill(issueTitle);
      await page
        .locator("#report-description")
        .fill(
          "Automated E2E verification: HDMI signal drops every 2 minutes in CSE Lab 01."
        );
      await page.getByRole("button", { name: /Submit Complaint/i }).click();

      // Redirects to /student/complaints/<id>
      await page.waitForURL(/\/student\/complaints\/[0-9a-f-]{36}$/, {
        timeout: 25000,
      });
      const studentDetailUrl = page.url();
      const complaintId = studentDetailUrl.split("/").pop()!;
      await expect(page.getByRole("heading", { name: issueTitle })).toBeVisible();

      // 3. Admin logs in -> opens complaint -> assigns to Kavita Deshmukh (staff.it@campusflow.edu)
      await logout(page);
      await loginAs(page, "admin@campusflow.edu", "/admin");
      await page.goto(`/admin/complaints/${complaintId}`);
      await expect(page.getByRole("heading", { name: issueTitle })).toBeVisible();

      await page.locator("#admin-assign-staff").click();
      await page.getByRole("option", { name: /Kavita Deshmukh/i }).click();
      await page.getByRole("button", { name: /Assign Technician/i }).click();
      await expect(page.getByText(/Technician assigned/i)).toBeVisible({
        timeout: 15000,
      });

      // 4. Staff (Kavita) logs in -> opens assigned task -> accepts -> starts work -> resolves with proof photo
      await logout(page);
      await loginAs(page, "staff.it@campusflow.edu", "/staff");
      await page.goto(`/staff/tasks/${complaintId}`);
      await expect(page.getByRole("heading", { name: issueTitle })).toBeVisible();

      await page.getByRole("button", { name: /Accept Assignment/i }).click();
      await expect(page.getByRole("button", { name: /Start Work/i })).toBeVisible({
        timeout: 15000,
      });

      await page.getByRole("button", { name: /Start Work/i }).click();
      await expect(page.getByRole("button", { name: /Mark Resolved/i })).toBeVisible({
        timeout: 15000,
      });

      // Upload mandatory resolution proof photo
      const fileInput = page.locator('input[type="file"]').first();
      await fileInput.setInputFiles(proofFilePath);
      await page
        .locator("#resolve-notes")
        .fill("Replaced faulty HDMI splitter and verified steady 1080p output.");
      await page.getByRole("button", { name: /Mark Resolved/i }).click();
      await expect(page.getByText(/Resolution Proof \(1\)/i)).toBeVisible({
        timeout: 25000,
      });

      // 5. Student logs back in -> verifies & closes with 5-star rating
      await logout(page);
      await loginAs(page, "student1@campusflow.edu", "/student");
      await page.goto(`/student/complaints/${complaintId}`);
      await expect(page.getByRole("button", { name: /Verify & Close/i })).toBeVisible({
        timeout: 15000,
      });

      await page.getByRole("button", { name: /Verify & Close/i }).click();
      await page
        .getByPlaceholder(/Optional feedback comment/i)
        .fill("Fast fix and crystal-clear projector display!");
      await page.getByRole("button", { name: /Confirm & Close/i }).click();

      await expect(page.getByText(/Resolution Feedback/i)).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page.getByText(/Fast fix and crystal-clear projector display!/i)
      ).toBeVisible();
    } finally {
      if (fs.existsSync(proofFilePath)) {
        fs.unlinkSync(proofFilePath);
      }
    }
  });
});
