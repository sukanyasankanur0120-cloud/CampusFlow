import { expect, test } from "@playwright/test";

test.describe("CampusFlow Foundation — Public Pages & Route Protection", () => {
  test("landing page renders tagline, capabilities, and auth CTAs", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /One Campus\. One Platform\./i })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Sign In/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Create Campus Account/i })).toBeVisible();
  });

  test("signup page exposes student and pending-approval faculty option only", async ({
    page,
  }) => {
    await page.goto("/signup");
    await page.getByRole("button", { name: /Faculty/i }).click();
    await expect(
      page.getByText(/pending review state until an administrator verifies/i)
    ).toBeVisible();
  });

  test("unauthenticated users are redirected from all role routes to /login", async ({
    page,
  }) => {
    for (const route of ["/student", "/faculty", "/staff", "/admin"]) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?redirect=${encodeURIComponent(route)}`));
    }
  });
});
