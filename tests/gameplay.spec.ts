import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("model gains and spending, inspect balance and export progression", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Gameplay analysis", exact: true })
    .click();
  await expect(page.locator(".gameplay")).toContainText("Actor.Jump()");
  await page.getByText("Resource flows", { exact: true }).click();
  await page
    .getByLabel("Resource", { exact: true })
    .selectOption("InventoryManager.coins");
  await page.getByLabel("CollectBounty actions").fill("3");
  await page.getByLabel("BuyPotion actions").fill("2");
  await expect(page.locator("output")).toHaveText("85");
  await page.getByText("Reset scenario").click();
  await expect(page.locator("output")).toHaveText("40");
  await page.getByText("Balance", { exact: true }).click();
  await expect(page.locator(".gauge")).toHaveCount(3);
  await page.getByText("Progression", { exact: true }).click();
  await expect(page.locator(".step")).toHaveCount(2);
  const pending = page.waitForEvent("download");
  await page.getByText("Export Markdown").click();
  const text = await readFile(await (await pending).path(), "utf8");
  expect(text).toContain("CollectBounty");
  expect(text).toContain("nextQuest");
  await page.getByText("FindTheKey.asset", { exact: true }).click();
  await expect(page.locator("aside h2")).toHaveText("FindTheKey.asset");
});
