import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
async function systems(page: Page) {
  await page
    .getByRole("button", { name: "Design document", exact: true })
    .click();
  await page.getByRole("button", { name: "Systems", exact: true }).click();
  return page.locator(".kbDetail");
}
test("inspect linked entities and open an indexed citation", async ({
  page,
}) => {
  await page.goto("/");
  const detail = await systems(page);
  await detail.getByRole("button", { name: "Buy potion" }).click();
  await expect(detail.locator("h2")).toHaveText("Buy potion");
  await expect(detail).toContainText("15 coins");
  await detail
    .getByText("Assets/Scripts/InventoryManager.cs:5")
    .first()
    .click();
  await expect(page.locator("aside h2")).toHaveText("InventoryManager.cs");
});
test("browse unrelated snapshots, validate conditions and recover from errors", async ({
  page,
}) => {
  await page.goto("/");
  const detail = await systems(page);
  const file = page.getByLabel("Open knowledge file");
  await file.setInputFiles("docs/examples/workshop.json");
  await page.getByLabel("Entity type").selectOption("Room");
  await expect(detail).toContainText("450 tokens");
  await expect(detail).toContainText("tier >= 2");
  await detail.locator(".kbWhen button").click();
  await expect(detail.locator("h2")).toHaveText("Forge");
  await page.getByLabel("Search entities").fill("missing");
  await expect(page.getByText("No matching entities")).toBeVisible();
  await file.setInputFiles("docs/examples/rhythm.json");
  await expect(detail).toContainText("false");
  await expect(detail).toContainText("same channel identifier");
  await detail.getByRole("button", { name: "Echo" }).click();
  await expect(detail.locator(".kbWhen")).toContainText("combo >= 12");
  await expect(detail.locator(".kbWhen")).toContainText("Not");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(detail).toBeVisible();
  expect(
    await page
      .locator(".knowledge")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await file.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator(".knowledge [role=alert]")).toContainText(
    "Cannot display",
  );
  await page.getByText("Return to project").click();
  await expect(detail.locator("h2")).toHaveText("Coins");
});
test("live project reads only published knowledge and tracks replacement and removal", async ({
  page,
}) => {
  await page.addInitScript(
    (doc) => {
      function entry(name: string, content: string) {
        return [
          name,
          { kind: "file", getFile: async () => new File([content], name) },
        ];
      }
      const hidden = {
        kind: "directory",
        async *entries() {
          yield [
            "draft.json",
            {
              kind: "file",
              getFile() {
                throw Error("Read draft");
              },
            },
          ];
          const value = localStorage.getItem("doc") ?? doc;
          if (value) yield entry("knowledge.json", value);
        },
      };
      Object.defineProperty(window, "showDirectoryPicker", {
        value: async () => ({
          name: "Example",
          async *entries() {
            yield entry("project.godot", "config_version=5");
            yield entry("Player.gd", "extends Node");
            yield [".gameatlas", hidden];
          },
        }),
      });
    },
    readFileSync("docs/examples/workshop.json", "utf8"),
  );
  await page.goto("/");
  await page.getByText("Open project").click();
  await expect(page.locator(".card")).toHaveCount(1);
  const detail = await systems(page);
  await expect(detail.locator("h2")).toHaveText("Forge");
  async function change(text: string) {
    await page.evaluate((value) => localStorage.setItem("doc", value), text);
    await page.getByTitle("Refresh", { exact: true }).click();
  }
  await change(readFileSync("docs/examples/rhythm.json", "utf8"));
  await expect(detail.locator("h2")).toHaveText("Current mix");
  await change("");
  await expect(page.locator(".knowledge")).toContainText(
    "No published knowledge",
  );
});
