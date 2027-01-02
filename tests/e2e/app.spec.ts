import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL(/\/(mentor|client|onboarding)/);
}

test.describe("public & auth", () => {
  test("home page renders the brand promise @mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/capable of being/i);
    await expect(page.getByRole("link", { name: /enroll now/i }).first()).toBeVisible();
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

  test("admin creates a discount code, turns it off and deletes it", async ({ page }) => {
    await page.goto("/mentor/settings");
    const form = page.getByTestId("discount-form");
    await expect(form).toBeVisible();
    await expect(async () => {
      await form.getByLabel("Code").fill("");
      await form.getByLabel("Code").fill("newyear 200");
      await expect(form.getByLabel("Code")).toHaveValue("NEWYEAR200");
    }).toPass();
    await form.getByLabel("Type").selectOption("amount");
    await form.getByLabel("Dollars").fill("200");
    await form.getByLabel(/Max uses/).fill("5");
    await form.getByRole("button", { name: /create code/i }).click();
    await expect(page.getByText("NEWYEAR200 is live: $200 off.")).toBeVisible();
    const row = page.getByTestId("discount-code").filter({ hasText: "NEWYEAR200" });
    await expect(row).toContainText("Used 0 of 5 times");
    await expect(row).toContainText("Active");
    await row.getByRole("button", { name: "Turn off NEWYEAR200" }).click();
    await expect(row).toContainText("Off");
    await expect(row.getByRole("button", { name: "Turn on NEWYEAR200" })).toBeVisible();
    await row.getByRole("button", { name: "Delete NEWYEAR200" }).click();
    await row.getByRole("button", { name: "Cancel" }).click();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Delete NEWYEAR200" }).click();
    await row.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText(/Code deleted/)).toBeVisible();
    await expect(page.getByTestId("discount-code").filter({ hasText: "NEWYEAR200" })).toHaveCount(0);
  });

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

  test("client profile shows the client's day as one timeline, with day steps and editing @mobile", async ({ page }) => {
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103");
    const day = page.getByTestId("client-day");
    await expect(day.getByRole("heading", { name: /James's Today/ })).toBeVisible();
    await expect(day.getByTestId("day-row").first()).toBeVisible();
    await expect(day.getByTestId("day-counts")).toContainText("Done");
    // An edit pencil opens the commitment editor in place.
    await day.getByRole("button", { name: /^Edit / }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    // Step back a day: open items there are missed, and can be excused.
    await day.getByRole("link", { name: "Previous day" }).click();
    await expect(page).toHaveURL(/\?day=\d{4}-\d{2}-\d{2}/);
    await expect(day.getByRole("link", { name: "Back to today" })).toBeVisible();
    await expect(day.getByRole("heading", { name: /James's (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/ })).toBeVisible();
    await day.getByRole("link", { name: "Back to today" }).click();
    await expect(day.getByRole("heading", { name: /James's Today/ })).toBeVisible();
  });

  test("mentor moves a client's meal from the day timeline", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo plan: run once");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101");
    const day = page.getByTestId("client-day");
    const mealRow = day.getByTestId("day-row").filter({ has: page.getByRole("button", { name: /^Change time for / }) }).first();
    await expect(mealRow).toBeVisible();
    const name = (await mealRow.getByRole("button", { name: /^Change time for / }).getAttribute("aria-label"))!.replace("Change time for ", "");
    await mealRow.getByRole("button", { name: `Change time for ${name}` }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Time").fill("05:05");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(`${name} moved.`)).toBeVisible();
    await expect(day.getByTestId("day-row").first()).toContainText(name);
    await expect(day.getByTestId("day-row").first()).toContainText("5:05");
    await day.getByRole("button", { name: `Change time for ${name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Default time" }).click();
    await expect(page.getByText(`${name} is back to its default time.`)).toBeVisible();
  });

  test("day timeline shows the day's workout exercises and edits the workout from there", async ({ page }) => {
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101");
    const day = page.getByTestId("client-day");
    // Step until a day with a planned workout (the demo plan has several a week).
    for (let i = 0; i < 6 && (await day.getByRole("button", { name: /^Show \d+ exercises?$/ }).count()) === 0; i++) {
      const before = await day.locator("p").first().textContent();
      await day.getByRole("link", { name: "Next day" }).click();
      await expect(day.locator("p").first()).not.toHaveText(before!);
    }
    await day.getByRole("button", { name: /^Show \d+ exercises?$/ }).first().click();
    await expect(day.getByTestId("day-workout-items").first().getByRole("listitem").first()).toBeVisible();
    // Change it from the timeline: the dialog is for that day only, and the row shows the new workout.
    await day.getByRole("button", { name: "Change workout" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: /^Workout for (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/ })).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Days" })).toHaveCount(0);
    await dialog.getByLabel("Workout", { exact: true }).selectOption({ label: "Lower Body A · 4 exercises" });
    await dialog.getByRole("button", { name: "Assign" }).click();
    await expect(page.getByText(/Lower Body A assigned to (Mon|Tue|Wed|Thu|Fri|Sat|Sun), every week\./)).toBeVisible();
    await expect(day.getByTestId("day-row").filter({ hasText: "Lower Body A" })).toHaveCount(1);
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
    // Already checked in (the other project ran first)? Wait for the form or its Edit button, then open it.
    const edit = page.getByRole("button", { name: "Edit" });
    const field = page.getByLabel("What went well today?");
    await expect(edit.or(field).first()).toBeVisible();
    if (await edit.isVisible()) await edit.click();
    await field.fill("Closed the quarter review on time.");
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

test.describe("commitment builder", () => {
  test("mentor adds a commitment and the client sees it today", async ({ page }) => {
    const title = `Stretch ${Date.now().toString().slice(-5)}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/commitments");
    await page.getByRole("button", { name: "Add commitment" }).click();
    await page.getByLabel("Title").fill(title);
    await page.locator("#c-pillar").selectOption("body");
    await page.getByRole("button", { name: "Daily" }).click();
    await page.getByRole("button", { name: "Add commitment" }).last().click();
    await expect(page.getByRole("button", { name: `Edit ${title}` })).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Marcus Reed");
    await expect(page.getByRole("button", { name: `Complete ${title}` })).toBeVisible();
  });

  test("ending a commitment removes it, undo brings it back", async ({ page }) => {
    const title = `Cold shower ${Date.now().toString().slice(-5)}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105/commitments");
    await page.getByRole("button", { name: "Add commitment" }).click();
    await page.getByLabel("Title").fill(title);
    await page.getByRole("button", { name: "Add commitment" }).last().click();
    await page.getByRole("button", { name: `More actions for ${title}` }).click();
    await page.getByRole("menuitem", { name: /End commitment/ }).click();
    await expect(page.getByRole("button", { name: `Edit ${title}` })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: `Edit ${title}` })).toBeVisible();
  });

  test("mentor can excuse a missed day and toggle a rest day", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103/commitments");
    const missed = page.getByRole("button", { name: /^Adjust .*Not logged/ });
    await expect(missed.first()).toBeVisible(); // count() doesn't wait for the page
    const before = await missed.count();
    expect(before).toBeGreaterThan(0);
    await missed.first().click();
    await page.getByRole("menuitem", { name: /Excuse/ }).click();
    await expect(missed).toHaveCount(before - 1);

    const day = page.getByRole("group", { name: "Rest days" }).getByRole("button").last();
    const was = await day.getAttribute("aria-pressed");
    await day.click();
    await expect(day).toHaveAttribute("aria-pressed", was === "true" ? "false" : "true");
  });

  test("a client cannot open the commitment builder", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/commitments");
    await expect(page.getByText("Commitment builder")).toHaveCount(0);
  });
});

test.describe("goals", () => {
  test("mentor feedback reaches the client; client updates progress and Big Three @mobile", async ({ page }) => {
    const note = `Keep going ${Date.now().toString().slice(-5)}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000104/goals");
    await page.getByRole("button", { name: "Feedback or update" }).first().click();
    await page.getByLabel("Feedback").fill(note);
    await page.getByRole("button", { name: "Share feedback" }).click();
    await expect(page.getByText(note)).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Priya Nair");
    await page.goto("/client/goals");
    await expect(page.getByText(note)).toBeVisible();
    await expect(page.getByRole("button", { name: "Feedback or update" })).toHaveCount(0);

    const first = page.getByRole("button", { name: /^(Complete|Reopen) / }).first();
    const pressed = await first.getAttribute("aria-pressed");
    await first.click();
    await expect(page.getByRole("button", { name: /^(Complete|Reopen) / }).first()).toHaveAttribute("aria-pressed", pressed === "true" ? "false" : "true");

    await page.getByRole("button", { name: "Update progress" }).first().click();
    const progress = `Interviewed one candidate ${Date.now().toString().slice(-6)}`;
    await page.getByLabel("Progress update").fill(progress);
    await page.getByRole("button", { name: "Save update" }).click();
    await expect(page.getByText(progress)).toBeVisible();
  });

  test("client can add a goal with a milestone", async ({ page }) => {
    const title = `Read 2 books ${Date.now().toString().slice(-5)}`;
    await signIn(page, "James Whitaker");
    await page.goto("/client/goals");
    await page.getByRole("button", { name: "New goal" }).click();
    await page.locator("#g-title").fill(title);
    await page.locator("#g-pillar").selectOption("mind");
    await page.getByRole("button", { name: "Add goal" }).click();
    const card = page.locator("article", { hasText: title });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Add milestone" }).click();
    await card.getByLabel("Milestone", { exact: true }).fill("Finish book one");
    await card.getByRole("button", { name: "Add", exact: true }).click();
    await expect(card.getByRole("button", { name: "Complete milestone Finish book one" })).toBeVisible();
  });
});

test.describe("mentor schedule", () => {
  test("changing the morning review time updates the Command Center", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/settings");
    await page.getByLabel("Morning review").fill("06:45");
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(page.getByText("Schedule saved")).toBeVisible();
    await page.goto("/mentor");
    await expect(page.getByRole("tab", { name: /6:45/ })).toBeVisible();
    // Restore the default so other tests see the standard schedule.
    await page.goto("/mentor/settings");
    await page.getByLabel("Morning review").fill("07:30");
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(page.getByText("Schedule saved")).toBeVisible();
  });

  test("rejects an afternoon review before the morning review", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/settings");
    await page.getByLabel("Afternoon review").fill("06:00");
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(page.getByText(/afternoon review must come after/i)).toBeVisible();
  });

  test("clients cannot open mentor settings", async ({ page }) => {
    await signIn(page, "Tom Becker");
    await page.goto("/mentor/settings");
    await expect(page).toHaveURL(/\/client/);
  });
});

test.describe("session workspace", () => {
  test("run a session: notes, complete, approve — client sees only the approved summary", async ({ page }) => {
    const tag = Date.now().toString().slice(-6);
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105/session");
    await page.getByRole("button", { name: "Start session" }).click();
    await page.getByLabel("Session note").fill(`Shared point ${tag}`);
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText(`Shared point ${tag}`)).toBeVisible();
    await page.getByRole("radio", { name: /Private/ }).click();
    await page.getByLabel("Session note").fill(`Secret ${tag}`);
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText(`Secret ${tag}`)).toBeVisible();

    await page.getByRole("button", { name: "Complete session" }).click();
    const summary = page.getByLabel("Session summary");
    await expect(summary).toContainText(`Shared point ${tag}`);
    await expect(summary).not.toContainText(`Secret ${tag}`);

    // Before approval the client sees nothing.
    const client = await page.context().browser()!.newContext();
    const cp = await client.newPage();
    await signIn(cp, "Tom Becker");
    await cp.goto("/client/mentor");
    await expect(cp.getByText(`Shared point ${tag}`)).toHaveCount(0);

    await summary.fill(`Tom, great session. Shared point ${tag}. Edited by mentor.`);
    await page.getByRole("button", { name: /Approve & share/ }).click();
    await expect(page.getByText(/summary shared/)).toBeVisible();

    await cp.reload();
    await expect(cp.getByText(/Edited by mentor/)).toBeVisible();
    await expect(cp.getByText(`Secret ${tag}`)).toHaveCount(0);
    await client.close();
  });

  test("clients cannot open the session workspace", async ({ page }) => {
    await signIn(page, "Tom Becker");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105/session");
    await expect(page.getByText("Session workspace")).toHaveCount(0);
  });
});

test.describe("onboarding", () => {
  test("new client completes all ten steps and the mentor sees the intake", async ({ page }) => {
    // Before: the mentor sees Alex in the onboarding card, outside the active-client stats.
    const pre = await page.context().browser()!.newContext();
    const pp = await pre.newPage();
    await signIn(pp, "Corey Mason");
    await expect(pp.getByText("1/10 steps")).toBeVisible();
    await expect(pp.getByRole("link", { name: "Alex Morgan" }).first()).toBeVisible();
    // The Clients page lists onboarding clients too, so a new client is never invisible.
    await pp.goto("/mentor/clients");
    await expect(pp.getByText(/1 onboarding/)).toBeVisible();
    await expect(pp.getByText("1/10 steps")).toBeVisible();
    await pre.close();

    await signIn(page, "Alex Morgan");
    await expect(page).toHaveURL(/\/onboarding/);
    // Can't skip ahead to the app.
    await page.goto("/client");
    await expect(page).toHaveURL(/\/onboarding/);

    await expect(page.getByRole("heading", { name: "Coaching agreement" })).toBeVisible();
    const accept = page.getByRole("button", { name: "Accept & continue" });
    await expect(accept).toBeDisabled();
    await page.getByRole("checkbox", { name: /accept the coaching agreement/ }).click();
    await accept.click();

    await expect(page.getByRole("heading", { name: "Privacy", exact: true }).first()).toBeVisible();
    await page.getByRole("checkbox", { name: /read the privacy notice/ }).click();
    await page.getByRole("checkbox", { name: /uses AI tools to help draft my plans/ }).click();
    await page.getByRole("button", { name: "Accept & continue" }).click();

    await expect(page.getByRole("heading", { name: "Scope & communication" })).toBeVisible();
    await expect(page.getByText(/988/).first()).toBeVisible();
    await page.getByRole("checkbox", { name: /non-clinical coaching/ }).click();
    await page.getByRole("checkbox", { name: /how and when my mentor responds/ }).click();
    await page.getByRole("button", { name: "Accept & continue" }).click();

    await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
    await page.getByLabel("What do you do?").fill("Owner, fictional HVAC company");
    await page.getByRole("checkbox", { name: "I own a business" }).click();
    await page.getByLabel("What does a typical weekday look like?").fill("Jobs 7 to 5, kids in the evening.");
    await page.getByLabel("Why mentorship, and why now?").fill("Growing fast and dropping my own habits.");
    await page.getByLabel("What do you want to be true in eight weeks?").fill("Training again and a lead tech in place.");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Fitness readiness" })).toBeVisible();
    await page.getByLabel("Date of birth").fill("1988-06-15");
    await page.getByLabel("Height, feet").fill("5");
    await page.getByLabel("Height, inches").fill("11");
    await page.getByLabel("Current weight (lb)").fill("212");
    await page.getByLabel("Fitness goals").fill("Get back to three workouts a week.");
    await page.getByRole("checkbox", { name: /injury, condition or limitation/ }).click();
    await page.getByLabel(/what should your mentor know/).fill("Old shoulder injury.");
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
    await page.getByRole("checkbox", { name: /check with a qualified professional/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Baseline goals" })).toBeVisible();
    await page.getByLabel("Purpose goal").fill("Hire a lead technician");
    await page.getByLabel("Body goal").fill("Train three times a week");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Training & preferences" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Weekly sessions" })).toBeVisible();
    await page.getByRole("radiogroup", { name: "Time" }).getByRole("radio").first().click();
    await page.getByRole("button", { name: "Book weekly sessions" }).click();

    await expect(page.getByRole("heading", { name: "Your program" })).toBeVisible();
    await expect(page.getByText("Establish the Foundation")).toBeVisible();
    await page.getByRole("button", { name: "Start my program" }).click();
    await expect(page).toHaveURL(/\/client$/);

    // Baseline self-assessment is scheduled and offered straight away.
    await page.getByRole("link", { name: /Baseline self-assessment/ }).click();
    await expect(page.getByText(/non-clinical coaching self-assessment/i)).toBeVisible();
    const submit = page.getByRole("button", { name: /left to rate|Submit self-assessment/ });
    await expect(submit).toHaveText("8 left to rate");
    for (const area of ["Mental well-being", "Physical fitness", "Nutrition habits", "Personal discipline", "Professional fulfillment", "Work-life balance", "Self-confidence", "Personal direction"]) {
      await page.getByRole("radio", { name: `${area}: 5` }).click();
    }
    await page.getByRole("button", { name: "Submit self-assessment" }).click();
    await expect(page).toHaveURL(/\/client\/progress/);
    await expect(page.getByRole("img", { name: "Self-assessment comparison" })).toBeVisible();

    // Mentor: intake visible, review task in priorities, onboarding card gone.
    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await expect(mp.getByText("Review Alex Morgan's onboarding").first()).toBeVisible();
    await mp.goto("/mentor/clients/00000000-0000-4000-8000-000000000106");
    await expect(mp.getByText("Owner, fictional HVAC company").first()).toBeVisible();
    await expect(mp.getByText(/Reported limitations/)).toBeVisible();
    await expect(mp.getByText("5′ 11″")).toBeVisible();
    await expect(mp.getByText("212 lb").first()).toBeVisible();
    await expect(mp.getByText(/Accepted · 2026-12-v1/).first()).toBeVisible();
    await mentor.close();
  });
});

test.describe("self-assessments", () => {
  test("client completes an overdue week-4 assessment and sees change since baseline; mentor's priority clears", async ({ page }) => {
    await signIn(page, "Priya Nair");
    await page.getByRole("link", { name: /Week 4 midpoint self-assessment/ }).click();
    await expect(page.getByText(/Baseline \d/).first()).toBeVisible();
    for (const area of ["Mental well-being", "Physical fitness", "Nutrition habits", "Personal discipline", "Professional fulfillment", "Work-life balance", "Self-confidence", "Personal direction"]) {
      await page.getByRole("radio", { name: `${area}: 8` }).click();
    }
    await page.getByRole("button", { name: "Submit self-assessment" }).click();
    await expect(page).toHaveURL(/\/client\/progress/);
    await expect(page.getByRole("list", { name: "Change since baseline" })).toBeVisible();
    // Submitted assessments can't be reopened.
    await page.goto("/client");
    await expect(page.getByRole("link", { name: /Week 4 midpoint self-assessment/ })).toHaveCount(0);

    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto("/mentor/clients/00000000-0000-4000-8000-000000000104");
    await expect(mp.getByRole("list", { name: "Assessment schedule" }).getByText(/Submitted/)).toHaveCount(2);
    await expect(mp.getByText(/self-assessment overdue/)).toHaveCount(0);
    await mentor.close();
  });

  test("mentor can complete an assessment with the client", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103");
    await page.getByRole("link", { name: /Complete with James/ }).first().click();
    await expect(page.getByText(/Enter James's own ratings/)).toBeVisible();
    for (const area of ["Mental well-being", "Physical fitness", "Nutrition habits", "Personal discipline", "Professional fulfillment", "Work-life balance", "Self-confidence", "Personal direction"]) {
      await page.getByRole("radio", { name: `${area}: 6` }).click();
    }
    await page.getByRole("button", { name: "Submit self-assessment" }).click();
    await expect(page).toHaveURL(/\/mentor\/clients\/00000000-0000-4000-8000-000000000103$/);
    await expect(page.getByRole("list", { name: "Assessment schedule" }).getByText(/Submitted/).nth(1)).toBeVisible();
  });
});

test.describe("program builder", () => {
  test("admin adds an item to the master template", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/program");
    const week = page.getByRole("group", { name: "Week 7" });
    await week.locator("summary").click();
    await week.getByRole("button", { name: "Add item" }).click();
    await week.getByRole("textbox", { name: "Item title" }).last().fill("Write your personal standards");
    await week.getByRole("button", { name: "Save week 7" }).click();
    await expect(page.getByText("Week 7 saved. Applies to new enrollments.")).toBeVisible();
    await page.reload();
    await page.getByRole("group", { name: "Week 7" }).locator("summary").click();
    await expect(page.getByRole("group", { name: "Week 7" }).getByRole("textbox", { name: "Item title" }).last()).toHaveValue("Write your personal standards");
  });

  test("mentor customises a client's week; client sees the item but not the private note and checks it off; reset restores", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103/program");
    const week = page.locator("details[open]");
    await week.getByRole("button", { name: "Add item" }).click();
    await week.getByRole("textbox", { name: "Item title" }).last().fill("Call two clients before 9am");
    await week.getByLabel("Private mentor notes").fill("Watch the workload this week");
    await week.getByRole("button", { name: /Save week \d/ }).click();
    await expect(page.getByText(/Week \d saved/)).toBeVisible();
    await expect(page.locator("details[open]").getByText("Customised")).toBeVisible();

    const client = await page.context().browser()!.newContext();
    const cp = await client.newPage();
    await signIn(cp, "James Whitaker");
    await cp.goto("/client/program");
    const item = cp.getByRole("checkbox", { name: "Call two clients before 9am: not done" });
    await expect(item).toBeVisible();
    await expect(cp.getByText("Watch the workload this week")).toHaveCount(0);
    await item.click();
    await expect(cp.getByRole("checkbox", { name: "Call two clients before 9am: done" })).toBeVisible();
    await cp.reload();
    await expect(cp.getByRole("checkbox", { name: "Call two clients before 9am: done" })).toBeVisible();
    await cp.goto("/mentor/program");
    await expect(cp.getByRole("button", { name: "Add item" })).toHaveCount(0);
    await client.close();

    await page.reload();
    await page.locator("details[open]").getByRole("button", { name: "Reset to template" }).click();
    await expect(page.getByText(/reset to the template/)).toBeVisible();
    await page.reload();
    await expect(page.locator("details[open]").getByRole("textbox", { name: "Item title" }).first()).toBeVisible();
    await expect(page.locator('details[open] input[value="Call two clients before 9am"]')).toHaveCount(0);
    await expect(page.locator("details[open]").getByText("Customised")).toHaveCount(0);
  });
});

test.describe("public enrollment", () => {
  test("applicant fills the form, pays (simulated), and lands in onboarding with answers pre-filled; mentor is told @mobile", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Enroll now" }).first().click();
    await expect(page).toHaveURL(/\/enroll$/);

    await page.getByRole("radio", { name: /Eight weekly payments/ }).click();
    await page.getByLabel("Full name").fill("Jordan Fictional");
    await page.getByLabel("Email").fill(`jordan.${Date.now()}@demo.builtdaily.test`);
    await page.getByLabel("What do you do?").fill("Owner, fictional roofing company");
    await page.getByRole("checkbox", { name: "I own a business" }).click();
    await page.getByLabel("What does a typical weekday look like?").fill("Site visits 7 to 4, quotes at night.");
    await page.getByLabel("Why mentorship, and why now?").fill("Business is growing faster than my habits.");
    await page.getByLabel("What do you want to be true in eight weeks?").fill("Training 3x a week and out of the office by 6.");
    await page.getByLabel("Fitness goals").fill("Lose the afternoon crash, deadlift again.");

    const pay = page.getByRole("button", { name: /Continue to secure payment/ });
    await expect(pay).toBeDisabled(); // terms not accepted yet
    await page.getByRole("checkbox", { name: "Accept terms" }).click();
    await pay.click();

    await expect(page).toHaveURL(/\/enroll\/checkout\?application=/);
    await expect(page.getByText("8 × $110, weekly")).toBeVisible();
    await page.getByRole("button", { name: /Pay \$110 \(simulated\)/ }).click();
    await page.getByRole("button", { name: "Continue to onboarding" }).click();

    // New account goes straight into onboarding; step 1 (account) is already done.
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByRole("heading", { name: "Coaching agreement" })).toBeVisible();
    await page.getByRole("checkbox", { name: /accept the coaching agreement/ }).click();
    await page.getByRole("button", { name: "Accept & continue" }).click();
    await page.getByRole("checkbox", { name: /read the privacy notice/ }).click();
    await page.getByRole("checkbox", { name: /uses AI tools to help draft my plans/ }).click();
    await page.getByRole("button", { name: "Accept & continue" }).click();
    await page.getByRole("checkbox", { name: /non-clinical coaching/ }).click();
    await page.getByRole("checkbox", { name: /how and when my mentor responds/ }).click();
    await page.getByRole("button", { name: "Accept & continue" }).click();

    // Application answers are already filled in.
    await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
    await expect(page.getByText(/Filled in from your application/)).toBeVisible();
    await expect(page.getByLabel("What do you do?")).toHaveValue("Owner, fictional roofing company");
    await expect(page.getByLabel("Why mentorship, and why now?")).toHaveValue("Business is growing faster than my habits.");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("Fitness goals")).toHaveValue("Lose the afternoon crash, deadlift again.");

    // The mentor gets a welcome task and sees the new client mid-onboarding.
    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await expect(mp.getByText(/Welcome Jordan Fictional/).first()).toBeVisible();
    await expect(mp.getByRole("link", { name: "Jordan Fictional" }).first()).toBeVisible();
    await mentor.close();
  });

  test("enrollment form keeps the applicant on the page when a required answer is missing @mobile", async ({ page }) => {
    await page.goto("/enroll");
    await page.getByLabel("Full name").fill("Sam Fictional");
    await page.getByLabel("Email").fill("sam@demo.builtdaily.test");
    await page.getByRole("checkbox", { name: "Accept terms" }).click();
    await page.getByRole("button", { name: /Continue to secure payment/ }).click();
    await expect(page).toHaveURL(/\/enroll$/);
  });

  test("demo checkout for an unknown application is not found", async ({ page }) => {
    const res = await page.goto("/enroll/checkout?application=00000000-0000-4000-8000-00000000dead");
    expect(res?.status()).toBe(404);
  });
});

test.describe("community group chat", () => {
  test("client posts, reacts to and deletes a message; badge and safety notice show @mobile", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await page.getByRole("link", { name: /^Chat/ }).click();
    await expect(page).toHaveURL(/\/client\/community$/);
    await expect(page.getByText(/call or text 988/).first()).toBeAttached();

    const text = `Leg day done ${Date.now()}`;
    const composer = page.getByRole("textbox", { name: "Message" });
    await composer.fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    const mine = page.getByRole("button", { name: new RegExp(`^You: ${text}`) });
    await expect(mine).toBeVisible();
    await expect(page.getByText("Delivered")).toBeVisible();
    await expect(composer).toHaveValue("");

    // Tapback on someone else's message.
    await page.getByRole("button", { name: /^Tom B\.: Can't Hurt Me/ }).click();
    const menu = page.getByRole("dialog", { name: "Message options" });
    await expect(menu.getByRole("button", { name: "Report" })).toBeVisible();
    await expect(menu.getByRole("button", { name: /Delete|Remove message/ })).toHaveCount(0); // not mine
    await menu.getByRole("button", { name: "React muscle" }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByLabel(/💪 1/).first()).toBeVisible();

    // Delete my own message.
    await mine.click();
    await page.getByRole("dialog", { name: "Message options" }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("button", { name: new RegExp(`^You: ${text}`) })).toHaveCount(0);
  });

  test("a client who hasn't joined sees the guidelines and joins with a display name", async ({ page }) => {
    // Alex finished onboarding in the onboarding test above and has never joined.
    await signIn(page, "Alex Morgan");
    await page.goto("/client/community");
    const join = page.getByRole("button", { name: "Join the chat" });
    await expect(join).toBeDisabled();
    await expect(page.getByLabel("Your name in the chat")).toHaveValue("Alex M.");
    await page.getByRole("checkbox", { name: "I agree to the chat guidelines" }).click();
    await join.click();
    await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
    await page.getByRole("textbox", { name: "Message" }).fill("Hi all, Alex here. Week one.");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("button", { name: /^You: Hi all, Alex here/ })).toBeVisible();
  });

  test("a report reaches the mentor, who removes the message and mutes the author", async ({ page }) => {
    // Danielle posts; James reports it.
    const text = `Spam link ${Date.now()}`;
    const dc = await page.context().browser()!.newContext();
    const dp = await dc.newPage();
    await signIn(dp, "Danielle");
    await dp.goto("/client/community");
    await dp.getByRole("textbox", { name: "Message" }).fill(text);
    await dp.getByRole("button", { name: "Send" }).click();
    await expect(dp.getByRole("button", { name: new RegExp(`^You: ${text}`) })).toBeVisible();

    const jc = await page.context().browser()!.newContext();
    const jp = await jc.newPage();
    await signIn(jp, "James");
    await jp.goto("/client/community");
    await jp.getByRole("button", { name: new RegExp(`: ${text}`) }).click();
    const menu = jp.getByRole("dialog", { name: "Message options" });
    await menu.getByRole("button", { name: "Report" }).click();
    await menu.getByLabel(/Why are you reporting/).fill("Off topic");
    await menu.getByRole("button", { name: "Report" }).click();
    await expect(jp.getByText("Thanks. Your mentor will take a look.")).toBeVisible();
    await jc.close();

    await signIn(page, "Corey Mason");
    await page.goto("/mentor/community");
    const report = page.getByRole("listitem").filter({ hasText: text });
    await expect(report.getByText("Reason: Off topic")).toBeVisible();
    await report.getByRole("button", { name: "Remove message" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: text })).toHaveCount(0);

    const danielle = page.getByRole("listitem").filter({ hasText: "Danielle O." }).last();
    await danielle.getByRole("button", { name: "Mute 24h" }).click();
    await expect(danielle.getByText("Muted")).toBeVisible();

    // Danielle can still read but can't post.
    await dp.reload();
    await expect(dp.getByRole("textbox", { name: "Message" })).toHaveCount(0);
    await expect(dp.getByText(/You're muted until|can't post right now/)).toBeVisible();

    await danielle.getByRole("button", { name: "Unmute" }).click();
    await expect(danielle.getByText("Muted")).toHaveCount(0);
    await dc.close();
  });

  test("client posts a photo; location data is stripped and only members can load it @mobile", async ({ page }, testInfo) => {
    const text = `Home gym finally set up (${testInfo.project.name} ${Date.now() % 100000})`;
    await signIn(page, "Priya");
    await page.goto("/client/community");
    // The file input only reacts once the page has hydrated; retry the pick until the preview appears.
    // Clear first: re-picking the same file on an input that kept it fires no change event.
    await expect(async () => {
      await page.getByLabel("Choose photo").setInputFiles([]);
      await page.getByLabel("Choose photo").setInputFiles("tests/e2e/fixtures/gps-photo.jpg");
      await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await page.getByRole("textbox", { name: "Message" }).fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    const bubble = page.getByRole("button", { name: `You: ${text}` }).first();
    await expect(bubble).toBeVisible({ timeout: 15_000 });

    const img = bubble.locator('img[src^="/api/community/photos/"]').or(page.locator('img[src^="/api/community/photos/"]').last()).first();
    await expect(img).toBeVisible();
    const src = (await img.getAttribute("src"))!;
    const res = await page.request.get(src);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/jpeg");
    const bytes = await res.body();
    expect(bytes.includes("FictionalCam")).toBe(false);
    expect(bytes.includes("Exif")).toBe(false);

    // Signed-out visitors get nothing.
    const anon = await page.context().browser()!.newContext();
    expect((await anon.request.get(new URL(src, page.url()).toString())).status()).toBe(404);
    await anon.close();
  });

  test("photos are only served to chat members", async ({ page }) => {
    const res = await page.request.get("/api/community/photos/00000000-0000-4000-8000-000000000001");
    expect(res.status()).toBe(404);
  });
});

test.describe("public site pages", () => {
  test("email links wait for a tap, so link scanners can't use them up", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=not-a-real-token&type=recovery&next=/auth/update-password");
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/login\?link=expired$/);
  });

  test("launch pricing shows the regular price crossed out @mobile", async ({ page }) => {
    for (const path of ["/", "/mentorship", "/enroll"]) {
      await page.goto(path);
      const struck = page.locator("s", { hasText: "$1,600" }).first();
      await expect(struck, path).toBeVisible();
      await expect(page.getByText("$800").first(), path).toBeVisible();
    }
    await page.goto("/mentorship");
    await expect(page.getByText("8 × $110")).toBeVisible();
  });

  test("every public page loads with the crisis notice and legal links in the footer @mobile", async ({ page }) => {
    const pages: [string, RegExp][] = [
      ["/coaches", /Meet the coaches/], ["/philosophy", /Automate the administration/], ["/method", /MIND\. BODY\. PURPOSE\./],
      ["/mentorship", /Eight weeks\. One mentor/], ["/faq", /Questions, answered/], ["/contact", /Let's talk/],
      ["/terms", /Terms of Service/], ["/privacy", /Privacy Policy/], ["/consumer-health-data", /Consumer Health Data Privacy Policy/],
    ];
    for (const [path, h1] of pages) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      const footer = page.getByRole("contentinfo");
      await expect(footer.getByText(/call or text/)).toBeVisible();
      await expect(footer.getByRole("link", { name: "Consumer Health Data Privacy Policy" })).toBeVisible();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, `${path} fits the screen`).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
  });

  test("home page navigation reaches the method and the legal pages", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Explore the program/ }).click();
    await expect(page).toHaveURL(/\/method$/);
    await page.getByRole("contentinfo").getByRole("link", { name: "Terms of Service" }).click();
    await expect(page.getByRole("heading", { name: "7. Cancellations and refunds" })).toBeVisible();
    await page.getByRole("link", { name: "Privacy Policy" }).first().click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test("FAQ answers open on tap @mobile", async ({ page }) => {
    await page.goto("/faq");
    const answer = page.getByText(/no streaks to lose/i);
    await expect(answer).toBeHidden();
    await page.getByText("What if I miss a day?").click();
    await expect(answer).toBeVisible();
  });

  test("enrollment terms link to the policies without ticking the box", async ({ page, context }) => {
    await page.goto("/enroll");
    const box = page.getByRole("checkbox", { name: "Accept terms" });
    const [tab] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "refund terms" }).click()]);
    await tab.waitForLoadState();
    expect(tab.url()).toMatch(/\/terms#refunds$/);
    await tab.close();
    await expect(box).not.toBeChecked();
  });

  test("contact form: validation, then the message reaches the mentor's task list @mobile", async ({ page }) => {
    await page.goto("/contact?topic=mentorship");
    await expect(page.getByLabel("Topic")).toHaveValue("mentorship");
    const email = `visitor.${Date.now()}@demo.builtdaily.test`;
    await page.getByLabel("Name").fill("Riley Fictional");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Message").fill("Too short");
    await page.getByRole("button", { name: "Send message" }).click();
    // The browser blocks a too-short message before it is sent.
    expect(await page.getByLabel("Message").evaluate((el: HTMLTextAreaElement) => el.validity.valid)).toBe(false);
    await expect(page.getByRole("heading", { name: "Message sent." })).toHaveCount(0);

    await page.getByLabel("Message").fill("Do the weekly calls work for someone on Pacific time with early site starts?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("heading", { name: "Message sent." })).toBeVisible();

    // Same address again within 10 minutes is politely refused.
    await page.getByRole("button", { name: "Send another message" }).click();
    await page.getByLabel("Name").fill("Riley Fictional");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Topic").selectOption("other");
    await page.getByLabel("Message").fill("Following up on my earlier message about call times.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /already have your message/ })).toBeVisible();

    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await expect(mp.getByText("Reply to Riley Fictional (website, mentorship)").first()).toBeVisible();
    await expect(mp.getByText(/Pacific time with early site starts/).first()).toBeVisible();
    await mentor.close();
  });
});

test.describe("sales pipeline", () => {
  test("mentor adds a lead, logs a call, moves it with the stage menu, and the funnel updates", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/pipeline");
    await expect(page.getByRole("heading", { name: "Pipeline", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Follow-ups due" })).toBeVisible();

    await page.getByRole("button", { name: "Add lead" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Morgan Test");
    await dialog.getByLabel("Email").fill("morgan@demo.builtdaily.test");
    await dialog.getByLabel("Referral source").fill("Gym referral");
    await dialog.getByRole("button", { name: "Add lead" }).click();
    await expect(page.getByText("Morgan Test added to the pipeline.")).toBeVisible();

    const newColumn = page.getByRole("region", { name: "New lead" });
    await expect(newColumn.getByRole("link", { name: "Morgan Test" })).toBeVisible();
    await newColumn.getByRole("link", { name: "Morgan Test" }).click();
    await expect(page.getByRole("heading", { name: "Morgan Test", level: 1 })).toBeVisible();

    await page.getByRole("textbox", { name: "Summary" }).fill("Intro call, wants to start in January.");
    await page.getByRole("button", { name: "Log it" }).click();
    await expect(page.getByText("Intro call, wants to start in January.")).toBeVisible();

    await page.getByLabel("Stage").selectOption("mentorship_offered");
    await expect(page.getByText("Morgan Test → Mentorship offered")).toBeVisible();
    await expect(page.getByText("Stage: New lead → Mentorship offered")).toBeVisible();

    await page.goto("/mentor/pipeline");
    await expect(page.getByRole("region", { name: "Mentorship offered" }).getByRole("link", { name: "Morgan Test" })).toBeVisible();
  });

  test("drag and drop moves a card between stages", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/pipeline");
    const card = page.getByRole("region", { name: "New lead" }).locator("[data-card]").filter({ hasText: "Sofia Mendes" });
    await card.dragTo(page.getByRole("region", { name: "Contacted" }));
    await expect(page.getByText("Sofia Mendes → Contacted")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("region", { name: "Contacted" }).getByRole("link", { name: "Sofia Mendes" })).toBeVisible();
  });

  test("clients cannot open the pipeline or a lead", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await page.goto("/mentor/pipeline");
    await expect(page).toHaveURL(/\/client/);
    await page.goto("/mentor/pipeline/00000000-0000-4000-8000-000000000301");
    await expect(page).toHaveURL(/\/client/);
  });

  test("an unknown lead is not found", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/pipeline/00000000-0000-4000-8000-000000009999");
    await expect(page.getByRole("heading", { name: "Lead not found" })).toBeVisible();
  });
});

test.describe("apply for mentorship", () => {
  test("the Enroll form offers a preferred coach, preselected from the link", async ({ page }) => {
    await page.goto("/enroll?coach=corey");
    await expect(page.getByLabel("Preferred coach")).toHaveValue("corey");
    await page.goto("/enroll");
    await expect(page.getByLabel("Preferred coach")).toHaveValue("");
    await expect(page.getByLabel("Preferred coach").locator("option")).toHaveText(["No preference: match me with the best fit", "Ike Ohanson", "Corey Mason"]);
  });

  test("Apply to work with a coach preselects that coach on the form", async ({ page }) => {
    await page.goto("/coaches");
    await page.getByRole("link", { name: "Apply to work with Ike" }).click();
    await expect(page).toHaveURL(/\/apply\?coach=ike/);
    await expect(page.getByLabel(/Preferred coach/)).toHaveValue("ike");
    await page.goto("/apply?coach=someone-else");
    await expect(page.getByLabel(/Preferred coach/)).toHaveValue("");
  });

  test("visitor applies without paying; the lead lands in the pipeline with a call task @mobile", async ({ page }, testInfo) => {
    const name = `Casey ${testInfo.project.name === "mobile" ? "Mobile" : "Desktop"} ${Date.now() % 100000}`;
    await page.goto("/");
    await page.getByRole("link", { name: "Talk to a coach first" }).first().click();
    await expect(page.getByRole("heading", { name: "Talk to a coach first." })).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Email", { exact: true }).fill(`casey.${Date.now()}@demo.builtdaily.test`);
    await page.getByLabel("Phone", { exact: true }).fill("(206) 555-0199");
    await page.getByLabel("Best time to call").selectOption("afternoon");
    await expect(page.getByLabel(/Preferred coach/)).toHaveValue("");
    await page.getByLabel(/Preferred coach/).selectOption({ label: "Corey Mason" });
    await page.getByLabel(/What do you do/).fill("Restaurant owner");
    await page.getByLabel(/main thing you want to change/).fill("Get my evenings back and train three times a week.");
    await page.getByRole("button", { name: "Request a call" }).click();
    // Consent is required before anything is sent.
    await expect(page.getByRole("heading", { name: "Application received." })).toHaveCount(0);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Request a call" }).click();
    await expect(page.getByRole("heading", { name: "Application received." })).toBeVisible();

    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await expect(mp.getByText(`Call ${name} (mentorship application)`).first()).toBeVisible();
    await mp.goto("/mentor/pipeline");
    await expect(mp.getByRole("region", { name: "Follow-ups due" }).getByText(name)).toBeVisible();
    await mp.getByRole("region", { name: "New lead" }).getByRole("link", { name }).click();
    await expect(mp.getByText("Restaurant owner · via Website application · $800")).toBeVisible();
    await mentor.close();
  });
});

test.describe("body stats and progress photos", () => {
  test("client updates stats and adds a before photo; the mentor sees it only while shared @mobile", async ({ page }, testInfo) => {
    const who = testInfo.project.name === "mobile" ? "Tom" : "James";
    const id = who === "Tom" ? "00000000-0000-4000-8000-000000000105" : "00000000-0000-4000-8000-000000000103";
    await signIn(page, who);
    await page.goto("/client/progress");
    const body = page.getByRole("region", { name: "Body stats" });
    await expect(body.getByText("Starting weight")).toBeVisible();
    await body.getByLabel("Today's weight (lb)").fill("150.5");
    await body.getByRole("button", { name: "Save" }).click();
    await expect(body.getByText("150.5 lb").first()).toBeVisible();

    await body.getByLabel("Choose a progress photo").setInputFiles("tests/e2e/fixtures/gps-photo.jpg");
    await expect(body.getByRole("checkbox", { name: "This is my before photo" })).toBeChecked();
    const upload = body.getByRole("button", { name: "Upload photo" });
    await expect(upload).toBeDisabled(); // photo consent first
    await body.getByRole("checkbox", { name: /how progress photos are stored/ }).click();
    await upload.click();
    await expect(body.getByRole("img", { name: /^Before photo/ })).toBeVisible();
    const src = await body.getByRole("img", { name: /^Before photo/ }).getAttribute("src");
    expect(src).toMatch(/^\/api\/progress-photos\//);

    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto(`/mentor/clients/${id}`);
    await expect(mp.getByRole("img", { name: /^Before photo/ })).toBeVisible();
    expect((await mp.request.get(src!)).status()).toBe(200);

    // Another client can't load it.
    const other = await page.context().browser()!.newContext();
    const op = await other.newPage();
    await signIn(op, "Priya");
    expect((await op.request.get(src!)).status()).toBe(404);
    await other.close();

    // Unshared: the mentor loses access.
    await body.getByRole("button", { name: "Stop sharing with mentor" }).click();
    await expect(body.getByRole("button", { name: "Share with mentor" })).toBeVisible();
    expect((await mp.request.get(src!)).status()).toBe(404);
    await mentor.close();

    page.once("dialog", (d) => void d.accept());
    await body.getByRole("button", { name: "Delete photo" }).click();
    await expect(body.getByRole("img", { name: /^Before photo/ })).toHaveCount(0);
  });
});

test.describe("financial dashboard", () => {
  test("admin sees collected vs contracted, filters by date and exports CSV; clients can't get in @mobile", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/finance?range=all");
    await expect(page.getByRole("heading", { name: "Finance" })).toBeVisible();
    for (const label of ["Collected", "Contracted, not yet paid", "Failed payments", "Refunded"]) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole("img", { name: "Collected by month" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Revenue by client" }).getByRole("link", { name: "Thomas Becker" })).toBeVisible();
    await expect(page.getByRole("link", { name: "All time" })).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "This month" }).click();
    await expect(page.getByRole("link", { name: "This month" })).toHaveAttribute("aria-current", "page");

    const href = await page.getByRole("link", { name: "Export CSV" }).getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toBe('"Paid on","Due date","Client","Program","Description","Installment","Status","Amount","Refunded","Net collected"');
    expect(csv).toContain('"failed"');

    await page.getByLabel("Active clients").fill("10");
    await expect(page.getByTestId("workload-hours")).not.toHaveText("0.0");

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Marcus");
    expect((await cp.request.get(href!)).status()).toBe(404);
    await cp.goto("/mentor/finance");
    await expect(cp.getByRole("heading", { name: "Finance" })).toHaveCount(0);
    await other.close();
  });

  test("My clients view shows only the mentor's own clients, with no export", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/finance?range=all");
    await page.getByRole("link", { name: "My clients" }).click();
    await expect(page.getByText("Your clients", { exact: true })).toBeVisible();
    await expect(page.getByText("Still to come", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Export CSV" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Acquisition" })).toHaveCount(0);
    await page.getByRole("link", { name: "All time" }).click();
    await expect(page).toHaveURL(/scope=mine/);
  });
});

test.describe("automations", () => {
  test("admin controls reminders; clients can opt out and can't reach the page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo settings: run once");
    test.setTimeout(90_000);
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/automations");
    await expect(page.getByRole("heading", { name: "Automations" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Preview" })).toHaveAttribute("aria-checked", "true");

    const morning = page.getByRole("checkbox", { name: "Morning commitments on" });
    await expect(morning).not.toBeChecked();
    await morning.click();
    await expect(page.getByText("Reminder on.")).toBeVisible();
    await page.getByLabel("Evening check-in time").fill("20:00");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Time saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Morning commitments on" })).toBeChecked();
    await expect(page.getByLabel("Evening check-in time")).toHaveValue("20:00");

    await page.getByRole("radio", { name: "Paused" }).click();
    await expect(page.getByRole("radio", { name: "Paused" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Run now" }).click();
    await expect(page.getByText("Reminders are paused. Nothing sent.")).toBeVisible();
    await page.getByRole("radio", { name: "Preview" }).click();
    await expect(page.getByRole("radio", { name: "Preview" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("checkbox", { name: "Morning commitments on" }).click();
    await expect(page.getByRole("checkbox", { name: "Morning commitments on" })).not.toBeChecked();

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Marcus");
    await cp.goto("/mentor/automations");
    await expect(cp.getByRole("heading", { name: "Automations" })).toHaveCount(0);
    expect((await cp.request.post("/api/cron/automations")).status()).toBe(401);
    await cp.goto("/client/settings");
    const opt = cp.getByRole("checkbox", { name: "Reminder emails" });
    await expect(opt).toBeChecked();
    await opt.click();
    await expect(cp.getByText("Reminder emails off.")).toBeVisible();
    await cp.reload();
    await expect(cp.getByRole("checkbox", { name: "Reminder emails" })).not.toBeChecked();
    await cp.getByRole("checkbox", { name: "Reminder emails" }).click();
    await expect(cp.getByText("Reminder emails on.")).toBeVisible();
    await other.close();
  });
});

test.describe("notifications", () => {
  test("everyone gets push + update-email settings; admin sees instant notification switches @mobile", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await signIn(page, testInfo.project.name === "mobile" ? "Priya" : "Danielle");
    await page.goto("/client/settings");
    await expect(page.getByText("Push notifications on this device")).toBeVisible();
    const email = page.getByRole("checkbox", { name: "Update emails" });
    await expect(email).toBeChecked();
    await email.click();
    await expect(page.getByText("Update emails off.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Update emails" })).not.toBeChecked();
    await page.getByRole("checkbox", { name: "Update emails" }).click();
    await expect(page.getByText("Update emails on.")).toBeVisible();

    // Sending a message still works with notifications wired in (they run after the response).
    await page.goto("/client/mentor");
    const box = page.getByRole("textbox").last();
    await box.fill(`Quick question ${testInfo.project.name}`);
    await page.getByRole("button", { name: /send/i }).last().click();
    await expect(page.getByText(/Sent\./)).toBeVisible();

    if (testInfo.project.name === "mobile") return;
    const other = await page.context().browser()!.newContext();
    const mp = await other.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto("/mentor/settings");
    await expect(mp.getByText("Push notifications on this device")).toBeVisible();
    await mp.goto("/mentor/automations");
    await expect(mp.getByRole("checkbox", { name: "New message on" })).toBeChecked();
    await expect(mp.getByRole("checkbox", { name: "Plan updated on" })).toBeChecked();
    await expect(mp.getByRole("checkbox", { name: "Client activity on" })).toBeChecked();
    await other.close();
  });
});

test.describe("community unread badge", () => {
  test("a new chat post shows a badge in the mentor menu until the chat is opened", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo chat: run once");
    test.setTimeout(90_000);
    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Marcus");
    await cp.goto("/client/community");
    const box = cp.getByRole("textbox", { name: "Message" });
    await expect(async () => {
      await box.fill(`Badge check ${Date.now() % 100000}`);
      await cp.getByRole("button", { name: "Send" }).click();
      await expect(box).toHaveValue("", { timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await other.close();

    await signIn(page, "Corey Mason");
    await page.goto("/mentor");
    const badge = page.getByLabel(/new in Built Daily Chat/).first();
    await expect(badge).toBeVisible();
    await page.goto("/mentor/community");
    await page.waitForTimeout(1_000);
    await page.goto("/mentor");
    await expect(page.getByLabel(/new in Built Daily Chat/)).toHaveCount(0);
  });
});

test.describe("site header", () => {
  test("stays at the top while scrolling; the menu closes on a tap outside, Escape or a link @mobile", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "phone menu");
    await page.goto("/");
    await page.mouse.wheel(0, 2500);
    await expect(async () => {
      const top = await page.getByRole("link", { name: "BUILT DAILY home" }).boundingBox();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
      expect(top!.y).toBeLessThan(40);
    }).toPass({ timeout: 5_000 });

    const menu = page.getByRole("button", { name: "Menu" });
    await expect(async () => {
      await menu.click();
      await expect(page.getByRole("link", { name: "Contact" }).first()).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 10_000 });
    await page.mouse.click(200, 700); // outside the menu
    await expect(page.locator("#site-menu")).toHaveCount(0);

    await menu.click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#site-menu")).toHaveCount(0);

    await menu.click();
    await page.locator("#site-menu").getByRole("link", { name: "FAQ" }).click();
    await expect(page).toHaveURL(/\/faq$/);
    await expect(page.locator("#site-menu")).toHaveCount(0);
  });
});

test.describe("quick assign workout", () => {
  test("mentor assigns a workout for today from the client profile; client sees it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo plan: run once");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105");
    await page.locator("#workouts").getByRole("button", { name: "Assign workout" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: /\(today\)/ })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByLabel("Workout").selectOption({ label: "Full Body Express · 4 exercises" });
    if (process.env.ASSIGN_SHOT) await page.screenshot({ path: process.env.ASSIGN_SHOT });
    await dialog.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(page.getByText(/^Full Body Express assigned to .+, every week\.$/)).toBeVisible();
    await expect(page.getByTestId("plan-day").filter({ hasText: "Full Body Express" })).toBeVisible();

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Tom Becker");
    await cp.goto("/client/training");
    await expect(cp.getByRole("heading", { name: "Today's workout" })).toBeVisible();
    await expect(cp.getByRole("button", { name: "How to do Kettlebell swing" })).toBeVisible();
    await other.close();
  });
  test("mentor adds an outdoor walk in a few taps; client sees it as minutes", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo plan: run once");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105");
    await page.locator("#workouts").getByRole("button", { name: "Add cardio" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Outdoor walk" })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "45", exact: true }).click();
    await dialog.getByLabel("Note").fill("Easy pace, get outside");
    await expect(dialog.getByRole("button", { name: /\(today\)/ })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("45-minute outdoor walk added every week.")).toBeVisible();

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Tom Becker");
    await cp.goto("/client/training");
    const row = cp.getByTestId("log-exercise").filter({ hasText: "Outdoor walk" });
    await expect(row).toContainText("45 min");
    await expect(row).toContainText("Easy pace, get outside");
    await other.close();
  });

  test("mentor schedules a different workout for next week only", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo plan: run once");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000105");
    await page.locator("#workouts").getByRole("button", { name: "Assign workout" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Week", { exact: true }).selectOption({ index: 1 });
    await expect(dialog.getByRole("checkbox", { name: /Repeat every week/ })).not.toBeChecked();
    await dialog.getByLabel("Workout", { exact: true }).selectOption({ label: "Full Body Express · 4 exercises" });
    await dialog.getByRole("button", { name: /^Wed / }).click();
    await dialog.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(page.getByText(/Full Body Express scheduled for .+, week of/)).toBeVisible();
    await expect(page.getByTestId("plan-dated")).toContainText("Full Body Express");
  });
});

test.describe("workout designer", () => {
  test("mentor builds a workout, assigns a plan, client logs sets; clients can't reach the designer", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo plan: run once");
    test.setTimeout(120_000);
    const name = `Leg Day ${Date.now() % 100000}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/workouts");
    await expect(page.getByRole("heading", { name: "Workouts", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "New workout" }).click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Search exercises").fill("goblet");
    await page.getByRole("button", { name: "Add Goblet squat" }).click();
    await page.getByLabel("Goblet squat sets").fill("2");
    await page.getByLabel("Goblet squat reps").fill("12");
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page.getByText("Workout created.")).toBeVisible();
    await expect(page.getByTestId("workout-template").filter({ hasText: name })).toContainText("2 × 12");

    // Assign it every day so the client sees it whatever today is.
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000102");
    await page.getByRole("button", { name: /Create plan|Edit plan/ }).click();
    for (const d of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) await page.getByLabel(`${d} workout`).selectOption({ label: name });
    await page.getByRole("button", { name: "Customize" }).first().click();
    await page.getByLabel("Goblet squat reps").fill("15");
    await page.getByRole("button", { name: "Save plan" }).click();
    await expect(page.getByText("Workout plan saved.")).toBeVisible();
    await expect(page.getByTestId("plan-day").first()).toContainText("2 × 15");
    await expect(page.getByTestId("plan-day").first().getByRole("button", { name: "How to do Goblet squat" })).toBeVisible();
    await expect(page.getByTestId("plan-gaps")).toHaveCount(0); // planned every day: no routine gaps

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Danielle Ortiz");
    await cp.goto("/client/training");
    await expect(cp.getByRole("heading", { name: "Today's workout" })).toBeVisible();
    // Animated how-to demo with form cues.
    await cp.getByRole("button", { name: "How to do Goblet squat" }).click();
    await expect(cp.getByRole("dialog").getByTestId("exercise-demo-figure")).toBeVisible();
    await expect(cp.getByTestId("exercise-cues")).toContainText("Hold the weight at your chest");
    if (process.env.DEMO_SHOT) await cp.screenshot({ path: process.env.DEMO_SHOT });
    await cp.keyboard.press("Escape");
    // Workout commitments link to today's planned workout instead of a bare "work out".
    await expect(cp.getByTestId("commitment-no-workout")).toHaveCount(0);
    if (await cp.getByTestId("commitment-workout").count()) {
      await expect(cp.getByTestId("commitment-workout").first()).toContainText(name);
      if (process.env.LINK_SHOT) await cp.getByTestId("commitment").first().screenshot({ path: process.env.LINK_SHOT });
    }
    await cp.getByLabel("Goblet squat set 1 weight").fill("50");
    await cp.getByLabel("Goblet squat set 1 reps").fill("15");
    await cp.getByLabel("Goblet squat set 2 weight").fill("55");
    await cp.getByLabel("Goblet squat set 2 reps").fill("12");
    await cp.getByRole("button", { name: "Log workout" }).click();
    await expect(cp.getByText(/Workout logged/)).toBeVisible();
    await expect(cp.getByText(/logged for today/)).toBeVisible();
    await cp.goto("/mentor/workouts");
    await expect(cp).not.toHaveURL(/\/mentor\/workouts/);
    await other.close();

    await page.reload();
    await expect(page.getByText("55 lb × 12")).toBeVisible();
  });
});

test.describe("team", () => {
  test("admin invites a mentor, assigns a client, turns access off; clients can't reach it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo team: run once");
    test.setTimeout(90_000);
    const n = Date.now() % 100000;
    const name = `Riley Test ${n}`;
    page.on("dialog", (d) => void d.accept());
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/team");
    await expect(page.getByRole("heading", { name: "Team", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Invite mentor" }).click();
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Email").fill(`riley${n}@demo.builtdaily.test`);
    await page.getByRole("button", { name: "Send invite" }).click();
    await expect(page.getByText("Invite sent.")).toBeVisible();
    const row = page.getByTestId("team-member").filter({ hasText: name });
    await expect(row).toContainText("Mentor");

    const alex = page.getByLabel("Mentor for Alex Morgan");
    await alex.selectOption({ label: name });
    await expect(page.getByText("Client reassigned.")).toBeVisible();
    await expect(row).toContainText("1 client");

    await row.getByRole("button", { name: "Turn off access" }).click();
    await expect(page.getByText("Access turned off. 1 client moved back to you.")).toBeVisible();
    await expect(row).toContainText("Access off");
    await expect(alex.locator("option:checked")).toHaveText(/Corey Mason/);

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "Marcus Reed");
    await cp.goto("/mentor/team");
    await expect(cp).not.toHaveURL(/\/mentor\/team/);
    await other.close();
  });
});

test.describe("remove client", () => {
  test("admin removes a client, they drop off every list and can't sign in, then restores them", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo clients: run once");
    test.setTimeout(90_000);
    const ALEX = "00000000-0000-4000-8000-000000000106";
    await signIn(page, "Corey Mason");
    await page.goto(`/mentor/clients/${ALEX}`);
    await page.getByRole("button", { name: "Remove client" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Remove client" }).click();
    await page.getByRole("button", { name: "Yes, remove" }).click();
    await expect(page.getByText(/Client removed/)).toBeVisible();
    await expect(page).toHaveURL(/\/mentor$/);

    await page.goto(`/mentor/clients/${ALEX}`);
    await expect(page.getByRole("button", { name: "Remove client" })).toHaveCount(0);
    await page.goto("/mentor/team");
    await expect(page.getByLabel("Mentor for Alex Morgan")).toHaveCount(0);
    await expect(page.getByTestId("removed-clients")).toContainText("Alex Morgan");

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await cp.goto("/login");
    await cp.getByRole("button", { name: /Alex Morgan/ }).click();
    await cp.waitForTimeout(1500);
    await cp.goto("/client");
    await expect(cp).toHaveURL(/\/login/);
    await other.close();

    await page.getByRole("button", { name: "Restore Alex" }).click();
    await expect(page.getByText(/Client restored/)).toBeVisible();
    await expect(page.getByLabel("Mentor for Alex Morgan")).toBeVisible();
  });
});

test.describe("messages inbox", () => {
  test("client message shows unread in the inbox; mentor opens the thread and replies", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo messages: run once");
    test.setTimeout(90_000);
    const n = Date.now() % 100000;
    const ask = `Quick question about Friday (${n})`;
    const reply = `Yes, let's move it to 9am (${n})`;

    const other = await page.context().browser()!.newContext();
    const cp = await other.newPage();
    await signIn(cp, "James Whitaker");
    await cp.goto("/client/mentor");
    await cp.getByLabel("Message your mentor").fill(ask);
    await cp.getByRole("button", { name: "Send" }).click();
    await expect(cp.getByText(ask)).toBeVisible();

    await signIn(page, "Corey Mason");
    await page.goto("/mentor/messages");
    await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
    await expect(page.getByLabel(/unread messages$/).first()).toBeVisible();
    const row = page.getByTestId("inbox-row").filter({ hasText: "James Whitaker" });
    await expect(row).toContainText(ask);
    await expect(row.getByLabel(/unread/)).toBeVisible();
    await row.click();

    await expect(page.getByRole("heading", { name: "James Whitaker", level: 1 })).toBeVisible();
    await expect(page.getByTestId("thread-message").filter({ hasText: ask })).toBeVisible();
    await page.getByLabel("Message James").fill(reply);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Message sent")).toBeVisible();
    await expect(page.getByTestId("thread-message").filter({ hasText: reply })).toBeVisible();

    await page.getByRole("link", { name: "All messages" }).click();
    await expect(row).toContainText(`You: ${reply}`);
    await expect(row.getByLabel(/unread/)).toHaveCount(0);

    await cp.reload();
    await expect(cp.getByText(reply)).toBeVisible();
    await other.close();
  });
});

test.describe("profile photos", () => {
  test("a client adds a profile photo; their mentor sees it, signed-out visitors can't, and it can be removed", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    const id = "00000000-0000-4000-8000-000000000102"; // Danielle
    await signIn(page, "Danielle");
    await page.goto("/client/settings");
    await expect(page.getByRole("button", { name: "Add photo" })).toBeVisible();
    await page.getByLabel("Profile photo file").setInputFiles("tests/e2e/fixtures/gps-photo.jpg");
    await expect(page.getByText("Profile photo updated")).toBeVisible();
    const img = page.locator(`img[src^="/api/avatar/${id}"]`).first();
    await expect(img).toBeVisible();
    const src = await img.getAttribute("src");
    expect((await page.request.get(src!)).headers()["content-type"]).toBe("image/jpeg");

    const mentor = await page.context().browser()!.newContext();
    const mp = await mentor.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto(`/mentor/clients/${id}`);
    await expect(mp.locator(`img[src^="/api/avatar/${id}"]`).first()).toBeVisible();
    expect((await mp.request.get(src!)).status()).toBe(200);
    await mentor.close();

    const anon = await page.context().browser()!.newContext();
    expect((await (await anon.newPage()).request.get(src!)).status()).toBe(404);
    await anon.close();

    await page.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Profile photo removed")).toBeVisible();
    await expect(page.locator(`img[src^="/api/avatar/${id}"]`)).toHaveCount(0);
  });
});

test.describe("daily timeline", () => {
  test("mentor schedules a timed commitment; the client sees it on the Timeline, switches views, completes and adjusts it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    const title = `Walk the dog ${Date.now().toString().slice(-5)}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000104/commitments");
    await page.getByRole("button", { name: "Add commitment" }).click();
    await page.getByLabel("Title").fill(title);
    await page.locator("#c-time").fill("18:40");
    await page.locator("#c-block").selectOption("family");
    await page.getByLabel("Send a reminder at this time").check();
    await page.getByLabel("Client can adjust the time").check();
    await page.locator("#c-pillar").selectOption("purpose");
    await page.getByRole("button", { name: "Daily" }).click();
    await page.getByRole("button", { name: "Add commitment" }).last().click();
    await expect(page.getByRole("button", { name: `Edit ${title}` })).toBeVisible();
    const preview = page.getByTestId("routine-preview");
    await expect(preview.getByText(title)).toBeVisible();
    await expect(preview.getByText("Family & Personal Time")).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Priya");
    await expect(page.getByTestId("daily-execution")).toBeVisible();
    await expect(page.getByRole("link", { name: "Timeline" })).toHaveAttribute("aria-current", "page");
    const family = page.getByTestId("timeline-section").filter({ hasText: "Family & Personal Time" });
    const row = family.getByRole("listitem").filter({ hasText: title });
    await expect(row).toContainText("6:40 PM");
    await expect(row).toContainText("Reminder 6:40 PM");
    await expect(row).toContainText("Purpose");

    const before = await page.getByTestId("daily-execution").textContent();
    await page.getByRole("button", { name: `Complete ${title}` }).click();
    await expect(page.getByRole("button", { name: `Undo ${title}` }).first()).toBeVisible();
    await expect(page.getByTestId("daily-execution")).not.toHaveText(before!);

    await page.getByRole("button", { name: `Adjust ${title}` }).click();
    await page.getByRole("dialog").getByLabel("Time", { exact: true }).fill("19:15");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved")).toBeVisible();
    await expect(family.getByRole("listitem").filter({ hasText: title })).toContainText("7:15 PM");

    await page.getByRole("link", { name: "Pillars" }).click();
    await expect(page).toHaveURL(/view=pillars/);
    await expect(page.getByRole("heading", { name: "Purpose", level: 3 })).toBeVisible();
    await expect(page.getByTestId("commitment").filter({ hasText: title })).toContainText("7:15 PM");

    expect((await page.request.post("/api/cron/commitment-reminders")).status()).toBe(401);
  });
});

test.describe("routine builder", () => {
  test("mentor drafts a commitment, previews and publishes; the client sees it on today's Timeline", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    const title = `Mobility flow ${Date.now().toString().slice(-5)}`;
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000104/routine");
    await expect(page.getByTestId("routine-stats")).toContainText("7-day completion");
    await page.getByRole("button", { name: "Add commitment" }).first().click();
    const editor = page.getByTestId("item-editor");
    await editor.getByLabel("Title").fill(title);
    await editor.getByLabel("Time", { exact: true }).fill("06:10");
    await editor.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("save-state")).toContainText("Draft saved");

    // The draft survives a reload and the client can't see it yet.
    await page.reload();
    await expect(page.getByRole("button", { name: `Edit ${title}` })).toBeVisible();
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByTestId("client-preview")).toContainText(title);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Review & publish" }).click();
    await expect(page.getByTestId("publish-summary")).toContainText(title);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByText(/Routine published/)).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Priya");
    const morning = page.getByTestId("timeline-section").filter({ hasText: "Morning Routine" });
    await expect(morning.getByRole("listitem").filter({ hasText: title })).toContainText("6:10 AM");
  });

  test("a template applied from the library becomes a reviewable draft; AI drafts explain when they're off", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/routines");
    await expect(page.getByTestId("template-library")).toContainText("Working Parent");
    const card = page.getByTestId("template-library").locator("div").filter({ hasText: "Weekend Reset" }).filter({ has: page.getByRole("button", { name: "Apply" }) }).last();
    await card.getByRole("button", { name: "Apply" }).click();
    await page.getByRole("dialog").getByRole("checkbox").first().check(); // James (most missed) is first
    await page.getByRole("dialog").getByRole("button", { name: "Create drafts" }).click();
    await expect(page.getByText(/Draft ready for 1 client/)).toBeVisible();
    await expect(page.getByTestId("routine-clients").getByRole("listitem").first()).toContainText("Draft");

    await page.getByTestId("routine-clients").getByRole("link").first().click();
    await expect(page.getByText("From template: Weekend Reset")).toBeVisible();
    await page.getByRole("tab", { name: /Sun/ }).click();
    await expect(page.getByRole("button", { name: "Edit Weekly review" })).toBeVisible();

    await page.getByRole("button", { name: "AI draft" }).click();
    await expect(page.getByTestId("ai-unavailable")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByText("Matches live routine")).toBeVisible();
  });

  test("routine pages work on a phone @mobile", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/routines");
    await expect(page.getByRole("heading", { name: "Routines" })).toBeVisible();
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/routine");
    await expect(page.getByTestId("routine-row").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Review & publish" })).toBeVisible();
  });
});

test.describe("nutrition", () => {
  test("mentor types calories, picks a template and assigns; the client sees the plan and checks in", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000104");
    await page.getByTestId("nutrition-card").getByRole("link", { name: /Build plan|Edit plan/ }).click();
    await page.getByTestId("calorie-input").fill("2200");
    await page.getByRole("radio", { name: /Lower Carb/ }).click();
    const preview = page.getByTestId("nutrition-preview");
    await expect(preview).toContainText("Lower Carb · 2,200 kcal");
    await expect(preview.getByTestId("macro-summary")).toContainText("193g"); // 35% of 2,200 kcal ÷ 4
    await page.getByTestId("calorie-input").fill("900");
    await expect(page.getByText("Enter 1,200–5,000 calories.")).toBeVisible();
    await expect(page.getByTestId("save-nutrition")).toBeDisabled();
    await page.getByTestId("calorie-input").fill("2200");
    // Swap dinner's ground beef for pork; portions re-balance and the swap can be undone.
    await preview.getByRole("button", { name: "Swap Lean ground beef (93%), cooked" }).click();
    await page.getByTestId("swap-dialog").getByRole("option", { name: /Pork tenderloin/ }).click();
    await expect(preview.getByTestId("meal-plan")).toContainText("Pork tenderloin, cooked");
    await expect(preview.getByRole("button", { name: "Undo 1 swap" })).toBeVisible();
    await expect(preview.getByText("swapped", { exact: true })).toHaveCount(1);
    await expect(preview).toContainText("Lower Carb · 2,200 kcal");
    // Hand edits: set an amount, remove a line, restore it.
    const firstFood = (await preview.getByTestId("meal-plan").getByRole("button", { name: /^Edit / }).first().getAttribute("aria-label"))!.slice(5);
    await preview.getByRole("button", { name: `Edit ${firstFood}` }).click();
    const edit = page.getByTestId("edit-food-dialog");
    await edit.getByRole("button", { name: "More" }).click();
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(preview.getByText("set", { exact: true })).toHaveCount(1);
    await expect(preview.getByRole("button", { name: "Undo 1 edit" })).toBeVisible();
    await preview.getByRole("button", { name: `Edit ${firstFood}` }).click();
    await edit.getByRole("button", { name: "Remove from plan" }).click();
    await expect(preview.getByTestId("removed-foods")).toContainText(firstFood);
    await preview.getByRole("button", { name: `Restore ${firstFood}` }).click();
    await expect(preview.getByTestId("removed-foods")).toHaveCount(0);
    await page.getByTestId("save-nutrition").click();
    await expect(page.getByText("Nutrition plan saved.")).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Priya Nair");
    await page.goto("/client/nutrition");
    await expect(page.getByText("Lower Carb", { exact: true })).toBeVisible();
    await expect(page.getByTestId("meal-plan")).toContainText("Breakfast");
    await expect(page.getByTestId("meal-plan")).toContainText("Pork tenderloin, cooked");
    await expect(page.getByRole("button", { name: "Swap Pork tenderloin, cooked" })).toBeVisible(); // clients can swap too (on-target options only)
    const card = page.getByTestId("nutrition-checkin");
    await card.getByRole("radio", { name: /4: Mostly/ }).click();
    await card.getByLabel("Hit protein").click();
    for (let i = 0; i < 3; i++) await card.getByRole("button", { name: "One more glass" }).click();
    await expect(card.getByTestId("water-count")).toHaveText("3");
    await card.getByRole("button", { name: "Save check-in" }).click();
    await expect(page.getByText("Nutrition check-in saved.")).toBeVisible();
    await expect(card.getByText("Checked in.")).toBeVisible();
  });

  test("client swaps a food from on-target options and can undo it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Marcus Reed");
    await page.goto("/client/nutrition");
    const meals = page.getByTestId("meal-plan");
    await meals.getByRole("button", { name: "Swap Salmon, cooked" }).click();
    const dialog = page.getByTestId("swap-dialog");
    await expect(dialog).toContainText("keeps you on your calories and macros");
    await dialog.getByRole("option", { name: /Lean sirloin steak/ }).click();
    await expect(page.getByText("Swapped. Portions adjusted")).toBeVisible();
    await expect(meals).toContainText("Lean sirloin steak, cooked");
    await expect(page.getByTestId("macro-summary")).toContainText("2,400"); // targets unchanged

    await page.context().clearCookies();
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/nutrition");
    await expect(page.getByTestId("client-swaps")).toContainText("Salmon, cooked → Lean sirloin steak, cooked");

    await page.context().clearCookies();
    await signIn(page, "Marcus Reed");
    await page.goto("/client/nutrition");
    await page.getByRole("button", { name: "Undo my swaps" }).click();
    await expect(page.getByText("Back to your mentor's plan.")).toBeVisible();
    await expect(page.getByTestId("meal-plan")).toContainText("Salmon, cooked");
  });

  test("meals show on the client's daily timeline at the mentor's times", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/nutrition");
    // Retry until the page has hydrated and the edit registers.
    await expect(async () => {
      await page.getByTestId("meal-times").getByLabel("Dinner time").fill("");
      await page.getByTestId("meal-times").getByLabel("Dinner time").fill("17:15");
      await expect(page.getByTestId("save-nutrition")).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.getByTestId("save-nutrition").click();
    await expect(page.getByText("Nutrition plan saved.")).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Marcus Reed");
    await page.goto("/client");
    const dinner = page.getByTestId("timeline-meal").filter({ hasText: "Dinner" });
    await expect(dinner).toBeVisible();
    await expect(page.getByRole("button", { name: /Dinner at 5:15 PM/ })).toBeVisible();
    await expect(page.getByTestId("daily-execution")).toBeVisible(); // meals aren't commitments
    if (process.env.MEAL_SHOT) await page.screenshot({ path: process.env.MEAL_SHOT, fullPage: true });
    await dinner.getByRole("button", { name: /see foods/ }).click();
    await expect(page.getByTestId("timeline-meal-foods")).toContainText("Salmon, cooked");
  });

  test("client moves a meal time; mentor sees it; client resets it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Marcus Reed");
    await page.goto("/client");
    await page.getByRole("button", { name: /Lunch at .*: see foods/ }).click();
    await expect(async () => {
      await page.getByLabel("My time for Lunch").fill("");
      await page.getByLabel("My time for Lunch").fill("13:30");
      await expect(page.getByRole("button", { name: "Save time" })).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.getByRole("button", { name: "Save time" }).click();
    await expect(page.getByText("Lunch moved.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lunch at 1:30 PM: see foods" })).toBeVisible();
    await expect(page.getByTestId("timeline-meal").filter({ hasText: "Lunch" }).getByTestId("meal-moved")).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101");
    await expect(page.getByTestId("meals-moved")).toContainText("Lunch to 1:30 PM");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101/nutrition");
    await expect(page.getByTestId("client-moved-meal")).toContainText("Marcus eats this at 1:30 PM");

    await page.context().clearCookies();
    await signIn(page, "Marcus Reed");
    await page.goto("/client");
    await page.getByRole("button", { name: "Lunch at 1:30 PM: see foods" }).click();
    await page.getByRole("button", { name: /Reset to 12:00 PM/ }).click();
    await expect(page.getByText("Lunch is back to your plan's time.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lunch at 12:00 PM: see foods" })).toBeVisible();
  });

  test("client checks off a meal; it doesn't touch execution and the mentor sees it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "shared demo state");
    await signIn(page, "Marcus Reed");
    await page.goto("/client");
    const execution = await page.getByTestId("daily-execution").textContent();
    await page.getByRole("button", { name: "Ate Breakfast" }).click();
    await expect(page.getByText("Breakfast checked off.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Undo Breakfast" })).toHaveAttribute("aria-pressed", "true");
    expect(await page.getByTestId("daily-execution").textContent()).toBe(execution);

    await page.context().clearCookies();
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000101");
    await expect(page.getByTestId("meals-followed")).toContainText("1 of 4 today");

    await page.context().clearCookies();
    await signIn(page, "Marcus Reed");
    await page.goto("/client");
    await page.getByRole("button", { name: "Undo Breakfast" }).click();
    await expect(page.getByText("Unchecked.")).toBeVisible();
  });

  test("client nutrition page and workouts/nutrition tabs on a phone @mobile", async ({ page }) => {
    await signIn(page, "Marcus Reed");
    await page.goto("/client/training");
    await page.getByRole("navigation", { name: "Body" }).getByRole("link", { name: "Nutrition" }).click();
    await expect(page).toHaveURL(/\/client\/nutrition/);
    await expect(page.getByTestId("macro-summary")).toContainText("2,400");
    await expect(page.getByTestId("nutrition-week")).toBeVisible();
  });
});

test.describe("personal to-dos", () => {
  test("client adds a to-do to their day; it doesn't count; their mentor sees it and can make it a commitment", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "changes shared demo state");
    const title = `Pick up kids ${Date.now() % 100000}`;
    await signIn(page, "Priya Nair");
    const execution = await page.getByTestId("daily-execution").textContent();
    await page.getByRole("button", { name: "Add to my day" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("What is it?").fill(title);
    await dialog.getByLabel(/^Time/).fill("23:30");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("Added to your day.")).toBeVisible();
    const row = page.getByTestId("timeline-todo").filter({ hasText: title });
    await expect(row).toContainText("My to-do · Today only");
    await row.getByRole("button", { name: `Done: ${title}` }).click();
    await expect(row).toHaveAttribute("data-done", "true");
    await page.reload();
    await expect(page.getByTestId("timeline-todo").filter({ hasText: title })).toHaveAttribute("data-done", "true");
    await expect(page.getByTestId("daily-execution")).toHaveText(execution!); // not counted

    // Edit: make it repeat
    await page.getByRole("button", { name: `Edit ${title}` }).click();
    await dialog.getByRole("radio", { name: "Repeat on days" }).click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("To-do saved.")).toBeVisible();
    await expect(page.getByTestId("timeline-todo").filter({ hasText: title })).not.toContainText("Today only");

    const other = await page.context().browser()!.newContext();
    const mp = await other.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto("/mentor/clients/00000000-0000-4000-8000-000000000104");
    const mrow = mp.getByTestId("day-row").filter({ hasText: title });
    await expect(mrow).toContainText("Their own to-do · not counted");
    await mrow.getByRole("button", { name: `Make ${title} a commitment` }).click();
    await mp.getByRole("menuitem", { name: "Purpose" }).click();
    await expect(mp.getByText(/Now a commitment/)).toBeVisible();
    await expect(mp.getByTestId("day-row").filter({ hasText: title })).not.toContainText("Their own to-do");
    await other.close();

    await page.reload();
    await expect(page.getByTestId("timeline-todo").filter({ hasText: title })).toHaveCount(0);
    await expect(page.getByText(title)).toBeVisible(); // now a commitment on their timeline
  });
});

test.describe("AI-assisted planning agreement", () => {
  test("a client who joined before it sees an Accept card; accepting turns AI drafts on for their mentor", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "changes shared demo state");
    await signIn(page, "Tom Becker");
    const card = page.getByTestId("ai-agreement");
    await expect(card).toContainText("Your mentor now uses AI tools to help draft your plans.");
    await card.getByRole("button", { name: "Read it" }).click();
    await expect(page.getByRole("dialog")).toContainText("Every AI draft is a starting point");
    await page.keyboard.press("Escape");
    await card.getByRole("button", { name: "Accept" }).click();
    await expect(page.getByText("Thanks. You're all set.")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("ai-agreement")).toHaveCount(0);

    const other = await page.context().browser()!.newContext();
    const mp = await other.newPage();
    await signIn(mp, "Corey Mason");
    await mp.goto("/mentor/clients/00000000-0000-4000-8000-000000000105");
    await expect(mp.getByText("AI-assisted planning")).toBeVisible();
    await expect(mp.getByText(/hasn't accepted the AI-assisted planning agreement/)).toHaveCount(0);
    await other.close();
  });
});

test.describe("intake editing", () => {
  test("mentor fills in a client's wake-up and work times and equipment; it's marked as updated by them", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "changes shared demo state");
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/clients/00000000-0000-4000-8000-000000000103");
    await page.getByRole("button", { name: "Edit Daily schedule" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Wakes up").fill("05:00");
    await dialog.getByLabel("Goes to bed").fill("21:30");
    await dialog.getByLabel("Work starts").fill("07:00");
    await dialog.getByLabel("Work ends").fill("16:00");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Daily schedule saved. AI drafts will use it.")).toBeVisible();
    const anchors = page.getByTestId("intake-anchors");
    await expect(anchors).toContainText("5:00 AM");
    await expect(anchors).toContainText("7:00 AM – 4:00 PM");
    await expect(page.getByTestId("intake-edited-anchors")).toContainText("Updated by");

    await page.getByRole("button", { name: "Edit Fitness" }).click();
    await dialog.getByLabel("Equipment they have").fill("Dumbbells 15–40 lb, resistance bands with door anchor");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Fitness saved. AI drafts will use it.")).toBeVisible();
    await expect(page.getByText("Dumbbells 15–40 lb, resistance bands with door anchor")).toBeVisible();
    await expect(page.getByTestId("intake-edited-fitness")).toBeVisible();
  });
});


test.describe("exercise search and home workouts", () => {
  test("mentor finds exercises by muscle or equipment and adds one with a tap; home band, dumbbell and ab workouts are ready", async ({ page }) => {
    await signIn(page, "Corey Mason");
    await page.goto("/mentor/workouts");
    for (const name of ["Home: Band Upper Body (door anchor)", "Home: Dumbbell Full Body", "Home: Abs & Core", "Home: 10-Minute Abs"]) {
      await expect(page.getByTestId("workout-template").filter({ hasText: name })).toBeVisible();
    }
    const lib = page.getByTestId("exercise-library");
    await page.getByLabel("Search the library").fill("door");
    await expect(lib.locator("li")).toHaveCount(6);
    await expect(lib).toContainText("Door-anchored band triceps pushdown");

    await page.getByRole("button", { name: "New workout" }).click();
    const dialog = page.getByRole("dialog");
    const picker = dialog.getByTestId("exercise-picker");
    await picker.getByRole("button", { name: "Bands", exact: true }).click();
    await expect(picker.getByRole("button", { name: "Add Door-anchored band row" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Add Bench press" })).toHaveCount(0);
    await picker.getByRole("button", { name: "Add Door-anchored band row" }).click();
    await picker.getByLabel("Search exercises").fill("chest dumbbell");
    await expect(picker.getByRole("button", { name: "Add Dumbbell floor press" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Add Bench press" })).toHaveCount(0);
    await picker.getByRole("button", { name: "Add Dumbbell floor press" }).click();
    await picker.getByRole("button", { name: "Abs", exact: true }).click();
    await picker.getByRole("button", { name: "Add Bicycle crunch" }).click();
    const items = dialog.getByTestId("workout-item");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText("Door-anchored band row");
    await expect(items.nth(2)).toContainText("Bicycle crunch");
    await expect(dialog.getByLabel("Bicycle crunch reps")).toHaveValue("15");
  });
});
