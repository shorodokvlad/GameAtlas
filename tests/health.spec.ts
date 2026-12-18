import { test, expect } from "@playwright/test";
test("inspect health evidence and open dependencies", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Project health" }).click();
  const tabs = page.locator(".healthTabs");
  await expect(
    page.locator(".finding").filter({ hasText: "InventoryManager.cs" }),
  ).toHaveCount(1);
  await tabs.getByText("Characters & enemies").click();
  await expect(page.getByLabel("Character or enemy")).toHaveValue(
    "Assets/Prefabs/Ash Knight.prefab",
  );
  await expect(
    page.locator(".finding").filter({ hasText: "Moss Slime" }),
  ).toContainText("Actor.cs");
  if (process.env.HEALTH_PREVIEW)
    await page.screenshot({ path: process.env.HEALTH_PREVIEW });
  await tabs.getByText("Unresolved").click();
  await expect(page.locator(".finding")).toContainText("MissingBadge.png");
  await tabs.getByText("Possibly unused").click();
  for (const name of [
    "Player.mat",
    "Crystal.png",
    "Chime.wav",
    "Chime copy.wav",
  ])
    await expect(
      page.locator(".finding").filter({ hasText: name }),
    ).toHaveCount(1);
  await tabs.getByText("Progression").click();
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(1);
  await page.locator(".graph").getByText("ExtraHeart.asset").click();
  await expect(page.locator("aside h2")).toHaveText("ExtraHeart.asset");
});
