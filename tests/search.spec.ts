import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test("mark an asset, combine filters and restore a saved search after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Organize asset").click();
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await page.getByLabel("Tags", { exact: true }).fill("Boss, Review");
  await page.getByLabel("Collections", { exact: true }).fill("Launch art");
  await page.getByText("Save labels").click();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Project search" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("All tags").selectOption("boss");
  await dialog.getByLabel("All collections").selectOption("launch art");
  await dialog.getByLabel("All types").selectOption("Images");
  await dialog.getByText("Favorites", { exact: true }).click();
  await expect(dialog.locator(".hit")).toHaveCount(1);
  await dialog.getByText("Save search and manage labels").click();
  await dialog.getByLabel("Search name").fill("Launch review");
  await dialog.getByText("Save search", { exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Search project" }).click();
  await dialog.getByText("Launch review", { exact: true }).click();
  await expect(dialog.locator(".hit")).toHaveCount(1);
  await expect(dialog.locator(".hit")).toContainText("Ash Knight.png");
  await page.setViewportSize({ width: 390, height: 840 });
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThan(2);
  await page.keyboard.press("Enter");
  await expect(page.locator("aside h2")).toHaveText("Ash Knight.png");
});
test("palette opens workspace commands and exact production, design and blueprint records", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("aside h2")).toBeVisible();
  async function jump(text: string) {
    await page.keyboard.press("Meta+k");
    const input = page.getByRole("dialog").getByLabel("Search project");
    await input.fill(text);
    await input.press("Enter");
  }
  await jump("Polish shield animation");
  await expect(page.getByLabel("Task title")).toHaveValue(
    "Polish shield animation",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await jump("Shadow step");
  await expect(page.getByLabel("Node name")).toHaveValue("Shadow step");
  await jump("Design document");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Rare cobalt guard");
  await jump("Overview");
  await expect(page.locator(".ov")).toBeVisible();
  await jump("rare cobalt");
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
    "Rare cobalt guard",
  );
});
test("browser organization import requires confirmation and is isolated by project", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined }),
  );
  await page.goto("/");
  async function load(name: string) {
    const root = info.outputPath(name, "Game");
    await mkdir(root, { recursive: true });
    await writeFile(root + "/project.godot", "");
    await writeFile(root + "/Actor.gd", "func fire(): pass");
    const picker = page.waitForEvent("filechooser");
    await page.getByText("Open project").click();
    await (await picker).setFiles(root);
    await expect(page.locator("aside h2")).toHaveText("Actor.gd");
    await page.getByRole("button", { name: "Search project" }).click();
    await page.getByText("Save search and manage labels").click();
  }
  await load("first");
  await page.getByLabel("Favorite Actor.gd").click();
  const dl = page.waitForEvent("download");
  await page.getByText("Export organization").click();
  const file = await (await dl).path();
  await page.keyboard.press("Escape");
  await load("second");
  await page.getByLabel("Import organization").setInputFiles(file);
  await expect(page.getByLabel("Favorite Actor.gd")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByText("Replace organization", { exact: true }).click();
  await expect(page.getByLabel("Favorite Actor.gd")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
