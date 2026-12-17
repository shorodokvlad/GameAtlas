import { test, expect } from "@playwright/test";
test("edit and restore a skill board, inspect quest evidence and tune a curve", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Blueprints").click();
  const skill = page.locator(".bpNode").filter({ hasText: "Double jump" });
  await expect(skill).toBeVisible();
  await expect(page.locator(".bpEdit")).toContainText("Reference found");
  const box = (await skill.boundingBox())!;
  await page.mouse.move(box.x + 22, box.y + 22);
  await page.mouse.down();
  await page.mouse.move(box.x + 22, box.y + 77, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => (await skill.boundingBox())!.y)
    .toBeGreaterThan(box.y + 30);
  await button("Add node").click();
  await page.getByLabel("Node name").fill("Glide");
  await page.getByLabel("Connect to").selectOption({ label: "Double jump" });
  await expect(page.locator(".bp .react-flow__edge-path")).toHaveCount(5);
  const exported = page.waitForEvent("download");
  await button("Export blueprint").click();
  const file = await (await exported).path();
  await button("Remove node").click();
  await page.locator(".bpImport input").setInputFiles(file);
  await button("Replace boards").click();
  await expect(
    page.locator(".bpNode").filter({ hasText: "Glide" }),
  ).toHaveCount(1);
  await page.reload();
  await button("Blueprints").click();
  await expect(
    page.locator(".bpNode").filter({ hasText: "Glide" }),
  ).toHaveCount(1);
  await button("Quests").click();
  await expect(page.locator(".bpEdit")).toContainText("Differs / 15");
  await page.getByLabel("Reward", { exact: true }).fill("15");
  await expect(page.locator(".bpEdit")).toContainText("Matches");
  await button("Undo").click();
  await expect(page.locator(".bpEdit")).toContainText("Differs");
  await button("Dialogue").click();
  await page.getByLabel("Dialogue text").fill("Welcome");
  await button("Crafting").click();
  await expect(page.locator(".bp")).toContainText("Margin per unit / 20");
  await button("Progression").click();
  await page.getByLabel("Preview level").fill("11");
  await expect(page.locator(".bpPlot b")).toHaveText("150");
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
