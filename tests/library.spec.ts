import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test("inspect art and follow a prefab to a scene", async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 850 });
  await page.goto("/");
  await expect(page.locator("aside img")).toBeVisible();
  await page.waitForLoadState("networkidle");
  if (process.env.PREVIEW) await page.screenshot({ path: process.env.PREVIEW });
  await page.getByRole("searchbox").fill("Knight.png");
  await expect(page.locator(".card")).toHaveCount(1);
  await page.locator("aside").getByText("Ash Knight.prefab").click();
  await page.locator("aside").getByText("Forest.unity").click();
  await expect(page.locator("aside h2")).toHaveText("Forest.unity");
  await page.setViewportSize({ width: 390, height: 840 });
  await page.getByRole("button", { name: /Images/ }).click();
  await page.getByTitle("List", { exact: true }).click();
  await expect(page.locator(".rows .card")).toHaveCount(13);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
test("read selected snapshot and exclude Library", async ({ page }, info) => {
  const root = info.outputPath("Sample");
  for (const dir of ["Assets", "Library"]) {
    await mkdir(root + "/" + dir, { recursive: true });
    await writeFile(root + "/" + dir + "/Hero.cs", "class Hero {}");
  }
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined }),
  );
  await page.goto("/");
  const picker = page.waitForEvent("filechooser");
  await page.getByText("Open project").click();
  await (await picker).setFiles(root);
  await expect(page.locator("aside h2")).toHaveText("Hero.cs");
  await expect(page.locator(".card")).toHaveCount(1);
});
test("compare timeline versions, filter scene changes and round-trip a snapshot", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Development history" }).click();
  await expect(page.locator(".change")).toHaveCount(3);
  await page
    .getByLabel("Location", { exact: true })
    .selectOption("Assets/Scenes/Keep.unity");
  await expect(page.locator(".change")).toHaveCount(1);
  await expect(page.locator(".change")).toContainText("Pickup.cs");
  await page.getByLabel("Compare against").selectOption("2");
  await page.getByLabel("Category", { exact: true }).selectOption("Upgrades");
  await expect(page.locator(".change")).toContainText("ExtraHeart.asset");
  await page.getByText("Capture snapshot").click();
  await expect(page.locator(".diff h2")).toHaveText("Snapshot 1");
  await expect(page.locator(".change")).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const exportPath = info.outputPath("history.gameatlas.json");
  await (await pending).saveAs(exportPath);
  await page.reload();
  await page.getByRole("button", { name: "Development history" }).click();
  await page.locator(".history input[type=file]").setInputFiles(exportPath);
  await expect(page.locator(".diff h2")).toHaveText("Snapshot 1");
  await page.getByText("Return to project").click();
  await expect(page.locator(".diff h2")).toHaveText("Balance pickups");
});
test("only the retained workspaces are available in navigation and search", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("aside h2")).toBeVisible();
  const labels = [
    "Overview",
    "Library",
    "Production",
    "Design document",
    "Unity Editor",
    "Development history",
  ];
  const nav = page.locator("nav");
  await expect(
    nav.getByRole("button", { name: "Search project" }),
  ).toBeVisible();
  for (const name of labels)
    await expect(nav.getByRole("button", { name, exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "Search project" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search project").fill("go to");
  await expect(
    dialog.getByText("Go to workspace", { exact: true }),
  ).toHaveCount(labels.length);
});
