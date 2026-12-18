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
  await page.getByText("View dependencies").click();
  const edges = page.locator(".react-flow__edge-path");
  await expect(edges).toHaveCount(5);
  await expect(edges.first()).toBeVisible();
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(edges).toHaveCount(2);
  const viewport = page.locator(".react-flow__viewport");
  const initial = await viewport.getAttribute("style");
  await page.locator(".react-flow__controls-zoomin").click();
  await expect(viewport).not.toHaveAttribute("style", initial!);
  await page.locator(".react-flow__controls-fitview").click();
  const box = await page.locator(".graph").boundingBox();
  const before = await viewport.getAttribute("style");
  await page.mouse.move(box!.x + 30, box!.y + 25);
  await page.mouse.down();
  await page.mouse.move(box!.x + 55, box!.y + 45, { steps: 5 });
  await page.mouse.up();
  await expect(viewport).not.toHaveAttribute("style", before!);
  await page.locator(".graph").getByText("Ash Knight.prefab").click();
  await expect(page.locator(".graph")).toContainText("Forest.unity");
  await page.locator(".graph").getByText("Forest.unity").click();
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
  await page.getByText("Scan report").click();
  await expect(page.locator("main")).toContainText("Hero.cs");
});
test("browse gameplay categories, check evidence and follow the selected prefab", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Game content" }).click();
  const categories = page.locator(".categories");
  await expect(page.locator(".card")).toHaveCount(25);
  await categories.getByText("Upgrades").click();
  await expect(page.locator(".evidence")).toContainText(
    "Folder match in Upgrades",
  );
  await categories.getByText("Enemies").click();
  await expect(page.locator(".card")).toHaveCount(2);
  await page.getByRole("searchbox").fill("moss");
  await expect(page.locator("aside h2")).toHaveText("Moss Slime.prefab");
  await expect(page.locator("aside img")).toBeVisible();
  await expect(page.locator(".evidence")).toContainText("slime");
  await page.getByText("View dependencies").click();
  await expect(page.locator(".graph")).toContainText("Moss Slime.png");
});
test("switch locations, separate content from files and retain scene after inspecting a reference", async ({
  page,
}) => {
  await page.goto("/");
  const world = page.getByRole("button", { name: "World explorer" });
  await world.click();
  await expect(page.locator(".world .react-flow__edge-path")).toHaveCount(1);
  await page.getByRole("button", { name: "Enemies 1" }).click();
  await expect(page.locator(".stock")).toHaveCount(1);
  await expect(page.locator(".stock")).toContainText("Moss Slime.prefab");
  await page.locator(".graph").getByText("Keep", { exact: true }).click();
  await expect(page.locator(".inventory h2")).toHaveText("Keep.unity");
  await page
    .locator(".filters")
    .getByText(/All files/)
    .click();
  await page.getByRole("searchbox").fill("Knight.png");
  await page.locator(".stock").click();
  await expect(page.locator("aside h2")).toHaveText("Ash Knight.png");
  await world.click();
  await expect(page.locator(".inventory h2")).toHaveText("Keep.unity");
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
