import { test, expect } from "@playwright/test";

test("Tin Town compares Forge tier 1 and 2 without claiming ownership or affordability", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();
  await page
    .getByRole("button", { name: "Scenario tester", exact: true })
    .click();

  await page
    .getByLabel("Open knowledge file")
    .setInputFiles("docs/examples/workshop.json");

  await page.getByLabel("Scenario target entity").selectOption("annex");
  const evalA = page.getByLabel("Scenario A evaluation");
  const evalB = page.getByLabel("Scenario B evaluation");
  await expect(evalA).toContainText("Unmet");
  await expect(evalB).toContainText("Unmet");

  await page.getByLabel("Scenario B Forge tier", { exact: true }).fill("2");

  const diff = page.getByRole("region", {
    name: "Scenario comparison summary",
  });
  await expect(diff).toContainText(
    "Forge -> makes available for purchase -> Glass Annex",
  );
  await expect(diff).toContainText("Unmet -> Satisfied");
  await expect(evalB).toContainText("Satisfied");
  await expect(evalB).toContainText("450 tokens");
  await expect(evalB).toContainText("Affordability is not evaluated");
  await expect(evalB).toContainText("does not claim player ownership");

  await page.getByRole("button", { name: "Reset scenarios" }).click();
  await expect(
    page.getByLabel("Scenario B Forge tier", { exact: true }),
  ).toHaveValue("1");
  await expect(evalB).toContainText("Unmet");
  await expect(diff).toContainText("No rule status changes");
});

test("Encore tests alternatives, negation, zero, false, missing inputs and reset", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();
  await page
    .getByRole("button", { name: "Scenario tester", exact: true })
    .click();

  await page
    .getByLabel("Open knowledge file")
    .setInputFiles("docs/examples/rhythm.json");

  await page.getByLabel("Scenario target entity").selectOption("echo");
  const evalB = page.getByLabel("Scenario B evaluation");
  await expect(
    page.getByLabel("Scenario B Current mix combo", { exact: true }),
  ).toHaveValue("0");
  await expect(
    page.getByLabel("Scenario B Current mix muted", { exact: true }),
  ).toHaveValue("false");
  await expect(evalB).toContainText("Unmet");
  await expect(evalB).toContainText("routes signal to");
  await expect(evalB).toContainText("Unconditional");

  // Practice mode satisfies Echo even with combo = 0.
  await page
    .getByLabel("Scenario B Current mix mode", { exact: true })
    .fill("practice");
  await expect(evalB).toContainText("Satisfied");

  // Negation: muting blocks Echo even in practice mode.
  await page
    .getByLabel("Scenario B Current mix muted", { exact: true })
    .selectOption("true");
  await expect(evalB).toContainText("Unmet");

  // Missing input: revert to live + unmuted, then mark combo missing.
  await page
    .getByLabel("Scenario B Current mix mode", { exact: true })
    .fill("live");
  await page
    .getByLabel("Scenario B Current mix muted", { exact: true })
    .selectOption("false");
  await page
    .getByLabel("Scenario B Current mix combo missing", { exact: true })
    .click();
  await expect(evalB).toContainText("Unknown");
  await expect(evalB).toContainText("Missing input: Current mix.combo");

  await page.getByRole("button", { name: "Reset scenarios" }).click();
  await expect(
    page.getByLabel("Scenario B Current mix combo", { exact: true }),
  ).toHaveValue("0");
  await expect(evalB).toContainText("Unmet");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(evalB).toBeVisible();
  expect(
    await page
      .locator(".knowledge")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
