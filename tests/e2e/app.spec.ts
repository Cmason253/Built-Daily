import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL(/\/(mentor|client)/);
}

test.describe("public & auth", () => {
  test("home page renders the brand promise @mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/capable of being/i);
    await expect(page.getByRole("link", { name: /book your discovery session/i }).first()).toBeVisible();
  });

  test("protected areas redirect to login when signed out", async ({ page }) => {
    for (const path of ["/mentor", "/client", "/mentor/clients"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("a forged session cookie is rejected", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "bd_demo_session", value: "00000000-0000-4000-8000-000000000001.9999999999.forged", url: baseURL! }]);
    await page.goto("/mentor");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("mentor command center", () => {
  test.beforeEach(async ({ page }) => signIn(page, "Corey Mason"));

  test("shows five clients and a priority queue", async ({ page }) => {
    await expect(page).toHaveURL(/\/mentor$/);
    await expect(page.getByRole("heading", { name: /priorit/i }).first()).toBeVisible();
    for (const name of ["Marcus Reed", "Danielle Ortiz", "James Whitaker", "Priya Nair", "Thomas Becker"]) {
      await expect(page.getByText(name).first()).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^Mark complete:/ }).first()).toBeVisible();
  });

  test("completing a priority removes it from the queue", async ({ page }) => {
    const buttons = page.getByRole("button", { name: /^Mark complete:/ });
    const before = await buttons.count();
    const label = await buttons.first().getAttribute("aria-label");
    await buttons.first().click();
    await expect(page.getByRole("button", { name: label! })).toHaveCount(0);
    await expect(buttons).toHaveCount(before - 1);
  });

  test("opens a client profile with private notes area", async ({ page }) => {
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103");
    await expect(page.getByRole("heading", { name: /James Whitaker/ })).toBeVisible();
    await expect(page.getByText(/private/i).first()).toBeVisible();
  });

  test("unknown client id renders not found", async ({ page }) => {
    // Streaming routes (loading.tsx) send 200 before notFound() resolves; assert the rendered boundary instead.
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000999");
    await expect(page.getByText(/client not found/i)).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
});

test.describe("client experience", () => {
  test("client home shows today's commitments @mobile", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await expect(page).toHaveURL(/\/client$/);
    await expect(page.getByText(/Mind|Body|Purpose/).first()).toBeVisible();
    await expect(page.getByRole("navigation").last()).toBeVisible();
  });

  test("client cannot open the mentor area or another client's profile @mobile", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await page.goto("/mentor");
    await expect(page).not.toHaveURL(/\/mentor$/);
    const res = await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000102");
    await expect(page.getByText("Danielle Ortiz")).toHaveCount(0);
    expect([200, 307, 404]).toContain(res?.status());
    await expect(page).not.toHaveURL(/\/mentor\/clients\//);
  });

  test("client can log a checkbox commitment and undo it @mobile", async ({ page }) => {
    await signIn(page, "Tom Becker");
    const complete = page.getByRole("button", { name: /^Complete / }).first();
    test.skip((await complete.count()) === 0, "Every commitment is already complete today");
    const title = (await complete.getAttribute("aria-label"))!.replace(/^Complete /, "");
    await complete.click();
    // Checkbox commitments complete immediately; numeric ones open a small form.
    const log = page.getByRole("button", { name: "Log" });
    if (await log.isVisible().catch(() => false)) {
      await page.getByRole("spinbutton").first().fill("1");
      await log.click();
    }
    await expect(page.getByRole("button", { name: `Undo ${title}` }).first()).toBeVisible();
  });

  test("client can submit the evening check-in @mobile", async ({ page }) => {
    await signIn(page, "Priya Nair");
    const edit = page.getByRole("button", { name: "Edit" });
    if (await edit.isVisible().catch(() => false)) await edit.click();
    await page.getByLabel("What went well today?").fill("Closed the quarter review on time.");
    await page.getByLabel("What challenged you today?").fill("Late meetings.");
    await page.getByLabel("What is your primary focus tomorrow?").fill("Morning workout before calls.");
    await page.getByRole("button", { name: "Save check-in" }).click();
    await expect(page.getByText("Closed the quarter review on time.")).toBeVisible();
  });

  test("mentor page shows non-emergency notice and crisis resources @mobile", async ({ page }) => {
    await signIn(page, "Danielle Ortiz");
    await page.goto("/client/mentor");
    await expect(page.getByText(/988/).first()).toBeVisible();
    await expect(page.getByText(/not an emergency|not monitored/i).first()).toBeVisible();
  });
});
