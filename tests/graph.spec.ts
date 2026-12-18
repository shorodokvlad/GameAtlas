import { test, expect } from "@playwright/test";

test("progression graph links selection, expands, zooms and resets", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();

  await page
    .locator(".kbDetail")
    .getByRole("button", { name: "Buy potion" })
    .click();
  await expect(page.locator(".kbDetail h2")).toHaveText("Buy potion");

  await page.getByRole("button", { name: "Open in graph" }).click();
  const canvas = page.getByRole("region", { name: "Progression graph canvas" });
  await expect(canvas).toBeVisible();
  await expect(canvas.locator('[data-graph-node="potion"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const sync = page.getByRole("region", {
    name: "Synchronized graph text view",
  });
  await expect(sync).toContainText("Buy potion");
  await expect(sync).toContainText("Coins");

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".kbZoomReadout")).toHaveText("120%");

  await page.getByRole("button", { name: "All entities (6)" }).click();
  await expect(sync).toContainText("Crystals");
  await expect(sync).toContainText("isolated");

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".kbZoomReadout")).toHaveText("100%");
  await expect(sync).not.toContainText("Crystals");

  await page.getByRole("button", { name: "Browse", exact: true }).click();
  await expect(page.locator(".kbDetail h2")).toHaveText("Buy potion");
});

test("Tin Town and Encore inspect relationships, conditions, prices and filters", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();
  await page
    .getByRole("button", { name: "Progression graph", exact: true })
    .click();

  const file = page.getByLabel("Open knowledge file");
  await file.setInputFiles("docs/examples/workshop.json");

  const sync = page.getByRole("region", {
    name: "Synchronized graph text view",
  });
  await expect(sync).toContainText("makes available for purchase");
  await expect(sync).toContainText("tier >= 2");

  // Inspect the condition reference separately from Glass Annex price.
  await sync.getByRole("button", { name: /tier >= 2/ }).click();
  const detail = page.locator(".kbGraphSide .kbDetail");
  await expect(detail).toContainText("Condition reference");
  await expect(detail).toContainText("scripts/Build.cs:28");

  // Select Glass Annex and inspect its price separately.
  await page.locator('[data-graph-node="annex"]').click();
  await expect(detail.locator("h2")).toHaveText("Glass Annex");
  await expect(detail).toContainText("450 tokens");
  await expect(detail).toContainText("data/buildings.json#/annex/price");

  // Switch to Encore and verify audio routing stays routing alongside nested conditions.
  await file.setInputFiles("docs/examples/rhythm.json");
  await expect(sync).toContainText("routes signal to");
  await expect(sync).toContainText("120 ms");
  await expect(sync).toContainText("inferred");
  await expect(sync).toContainText("All");
  await expect(sync).toContainText("Any");
  await expect(sync).toContainText("Not");

  await page.getByLabel("Link type").selectOption("relationships");
  await expect(sync).toContainText("routes signal to");
  await expect(sync).toContainText("No condition references match");

  await page.getByLabel("Link type").selectOption("conditions");
  await expect(sync).toContainText("No directed relationships match");
  await expect(sync).toContainText("combo >= 12");
});

test("keyboard navigation, cycles, isolated entities and narrow layout", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();
  await page
    .getByRole("button", { name: "Progression graph", exact: true })
    .click();

  const cyclic = JSON.stringify({
    version: 1,
    project: { id: "cycle-demo", name: "Cycle Demo" },
    systems: [{ id: "core", name: "Core" }],
    entities: [
      {
        id: "alpha",
        name: "Alpha",
        type: "Step",
        system: "core",
        evidence: [{ file: "cycle.txt", line: 1, confidence: "observed" }],
      },
      {
        id: "beta",
        name: "Beta",
        type: "Step",
        system: "core",
        evidence: [{ file: "cycle.txt", line: 2, confidence: "observed" }],
      },
      {
        id: "solo",
        name: "Solo Node",
        type: "Step",
        system: "core",
        evidence: [{ file: "cycle.txt", line: 3, confidence: "observed" }],
      },
    ],
    relationships: [
      {
        id: "ab",
        from: "alpha",
        to: "beta",
        type: "leads to",
        evidence: [{ file: "cycle.txt", line: 4, confidence: "observed" }],
      },
      {
        id: "ba",
        from: "beta",
        to: "alpha",
        type: "resets",
        evidence: [{ file: "cycle.txt", line: 5, confidence: "observed" }],
      },
    ],
  });
  await page.getByLabel("Open knowledge file").setInputFiles({
    name: "cycle.json",
    mimeType: "application/json",
    buffer: Buffer.from(cyclic),
  });

  const alphaNode = page.locator('[data-graph-node="alpha"]');
  await alphaNode.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-graph-node="beta"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".kbGraphSide .kbDetail h2")).toHaveText("Beta");

  await page.keyboard.press("+");
  await expect(page.locator(".kbZoomReadout")).toHaveText("120%");
  await page.keyboard.press("0");
  await expect(page.locator(".kbZoomReadout")).toHaveText("100%");

  await page.getByLabel("Focused entity").selectOption("solo");
  await expect(page.locator('[data-graph-node="solo"]')).toContainText(
    "Isolated",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("region", { name: "Progression graph canvas" }),
  ).toBeVisible();
  expect(
    await page
      .locator(".knowledge")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
