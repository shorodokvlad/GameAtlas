import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test("dashboard reflects planning changes and remembers widget order", async ({
  page,
}) => {
  await page.goto("/");
  const overview = page
    .locator("nav")
    .getByRole("button", { name: "Overview", exact: true });
  await overview.click();
  await expect(page.locator(".ovStats")).toContainText("90");
  await expect(page.locator(".ovStats")).toContainText("25%");
  await page.locator(".ovStats button").first().click();
  await expect(page.getByText(/Start at 100/)).toBeVisible();
  await page.locator(".ovStats button").first().click();
  await page.locator(".ovChart button").first().click();
  await expect(page.locator(".ovChart button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByText("Customize", { exact: true }).click();
  await page.getByLabel("Move Activity earlier").click();
  await page.getByRole("checkbox", { name: "Asset types" }).uncheck();
  await page.reload();
  await overview.click();
  await expect(page.locator(".ovGrid section").first()).toHaveAttribute(
    "aria-label",
    "Activity",
  );
  await expect(page.locator(".ovGrid section")).toHaveCount(4);
  await page.getByText("Open production").click();
  await page.getByText("New task").click();
  await page.getByLabel("Task title").fill("Test release");
  await page.getByLabel("Due date").fill("2020-04-04");
  await page.getByText("Save task").click();
  await overview.click();
  await expect(page.locator(".ovStats")).toContainText("85");
  await expect(page.locator(".ovStats")).toContainText("2 of 9 complete");
  await expect(page.locator(".ovGrid")).toContainText("Test release");
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.locator(".ovStats button").last().click();
  await expect(page.locator(".card")).toHaveCount(3);
});
test("switch browser folders with separate snapshots and identical project names", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined }),
  );
  await page.goto("/");
  const tab = (name: string) =>
    page.locator("nav").getByRole("button", { name, exact: true });
  await tab("Overview").click();
  async function add(name: string, paths: string[]) {
    const root = info.outputPath(name, "Game");
    await mkdir(root, { recursive: true });
    for (const path of paths) await writeFile(root + "/" + path, "");
    const pick = page.waitForEvent("filechooser");
    await page.getByText("Open another project").click();
    await (await pick).setFiles(root);
  }
  await add("A", ["project.godot", "Runner.gd"]);
  await expect(page.locator(".ovHead h2")).toHaveText("Game");
  await tab("Development history").click();
  await page.getByText("Capture snapshot").click();
  await tab("Overview").click();
  await add("B", ["project.godot", "Monster.gd", "World.tscn"]);
  await expect(page.locator(".ovStats b").nth(2)).toHaveText("2");
  await expect(page.locator(".ov")).toContainText("Capture a baseline");
  await page.locator(".ovLine").filter({ hasText: "Godot / 1 asset" }).click();
  await expect(page.locator(".ov")).toContainText("Snapshot 1");
  await expect(page.locator(".ovStats b").nth(2)).toHaveText("1");
});
