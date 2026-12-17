import { test, expect } from "@playwright/test";
test("browse clusters, inspect a script dependency and turn off inferred paths", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Project graph", exact: true })
    .click();
  const panel = page.locator(".archPanel");
  await expect(page.locator(".archLegend")).toContainText("1 inferred");
  if (process.env.ARCH_PREVIEW)
    await page.screenshot({ path: process.env.ARCH_PREVIEW });
  await page.locator(".graph").getByText("Systems", { exact: true }).click();
  await expect(panel.locator(".archRow")).toHaveCount(3);
  await panel
    .locator(".archRow")
    .filter({ hasText: "InventoryManager.cs" })
    .click();
  await expect(panel).toContainText("Inferred (InventoryManager)");
  await expect(panel).toContainText("Ember Chest.prefab");
  await page.getByLabel("Infer C# links").uncheck();
  await expect(panel).not.toContainText("Pickup.cs");
  await expect(panel).toContainText("Ember Chest.prefab");
  await page.getByLabel("Infer C# links").check();
  await page.getByRole("button", { name: "Asset types", exact: true }).click();
  await panel.getByText("Links", { exact: true }).click();
  await page.getByRole("searchbox").fill("pickup inventory");
  await expect(panel.locator(".archPair")).toHaveCount(1);
  await panel.getByText("Links", { exact: true }).click();
  await page.getByRole("searchbox").fill("Pickup.cs");
  await panel.locator(".archRow").click();
  await panel.getByRole("button", { name: "References (1)" }).click();
  await expect(panel).toContainText("Inferred C# type InventoryManager");
  await panel.getByText("Open in library").click();
  await expect(page.locator("aside h2")).toHaveText("Pickup.cs");
  await page.getByText("Analyze impact").click();
  await expect(panel.locator("h2")).toHaveText("Pickup.cs");
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
