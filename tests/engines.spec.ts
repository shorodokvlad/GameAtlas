import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test("open Godot, follow declarations and resource edges, then switch to an Unreal inventory", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined }),
  );
  await page.goto("/");
  async function load(name: string, files: Record<string, string>) {
    const root = info.outputPath(name);
    for (const [path, text] of Object.entries(files)) {
      await mkdir(root + "/" + path.split("/").slice(0, -1).join("/"), {
        recursive: true,
      });
      await writeFile(root + "/" + path, text);
    }
    const picker = page.waitForEvent("filechooser");
    await page.getByText("Open project").click();
    await (await picker).setFiles(root);
  }
  const tab = (name: string) => page.getByRole("button", { name, exact: true });
  await load("GodotGame", {
    "project.godot": 'config/features=PackedStringArray("4.4")',
    "Actors/Runner.gd": "signal landed\nfunc jump():\n pass",
    "Start.tscn":
      '[ext_resource type="Script" path="res://Actors/Runner.gd" id="1"]',
    ".godot/cache.png": "ignored",
  });
  await expect(page.locator("nav section")).toContainText("Godot 4.4");
  await expect(tab("Unity Editor")).toHaveCount(0);
  await expect(page.locator(".card")).toHaveCount(2);
  await tab("GDScript").click();
  await page.getByLabel("Declaration type").selectOption("func");
  await expect(page.locator(".signal")).toHaveCount(1);
  await tab("Actors/Runner.gd / line 2").click();
  await expect(page.locator("aside h2")).toHaveText("Runner.gd");
  await expect(page.locator("aside")).toContainText("Start.tscn");
  await tab("World explorer").click();
  await expect(page.locator("main")).toContainText("Start");
  await load("UnrealGame", {
    "Atlas.uproject": '{"EngineAssociation":"5.6"}',
    "Content/Forest.umap": "map",
    "Source/Foo.cpp": "src",
    "Saved/Tmp.cpp": "ignored",
  });
  await expect(page.locator("nav section")).toContainText("Unreal 5.6");
  await expect(tab("GDScript")).toHaveCount(0);
  await expect(page.locator(".card")).toHaveCount(2);
  await expect(page.locator("aside")).toContainText("File inventory only");
  await tab("Development history").click();
  await tab("Capture snapshot").click();
  await expect(page.locator(".diff h2")).toContainText("Snapshot 1");
});
test("live directory access reads a Godot root and skips generated folders", async ({
  page,
}) => {
  await page.addInitScript(() => {
    function entry(name: string, text: string) {
      return [
        name,
        { kind: "file", getFile: async () => new File([text], name) },
      ];
    }
    const scripts = {
      kind: "directory",
      async *entries() {
        yield entry(
          "Knight.gd",
          "class_name Knight\nextends CharacterBody2D\nsignal health_changed(value)\n@export var speed = 140\nfunc jump():\n pass\nfunc take_damage(amount):\n pass",
        );
        yield entry(
          "Portal.gd",
          'extends Area2D\nsignal entered\nconst KEEP = preload("res://Keep.tscn")\nfunc unlock():\n pass',
        );
      },
    };
    const root = {
      name: "Emberfall",
      async *entries() {
        yield entry(
          "project.godot",
          'config/features=PackedStringArray("4.4")',
        );
        yield entry(
          "Keep.tscn",
          '[ext_resource path="res://Actors/Knight.gd" id="1"]',
        );
        yield ["Actors", scripts];
        yield [".godot", scripts];
        yield ["build", scripts];
      },
    };
    Object.defineProperty(window, "showDirectoryPicker", {
      value: async () => root,
    });
  });
  await page.goto("/");
  await page.getByText("Open project").click();
  await expect(page.locator(".card")).toHaveCount(3);
  await page.getByRole("button", { name: "GDScript", exact: true }).click();
  await expect(page.locator(".signal")).toHaveCount(10);
  if (process.env.GODOT_PREVIEW)
    await page.screenshot({ path: process.env.GODOT_PREVIEW });
  await page.getByLabel("Search GDScript").fill("damage");
  await expect(page.locator(".signal")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
