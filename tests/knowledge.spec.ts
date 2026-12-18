import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test("design map loads separate project metadata and follows custom relationships", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined }),
  );
  await page.goto("/");
  const dir = info.outputPath("Voyage");
  await mkdir(dir, { recursive: true });
  await writeFile(dir + "/project.godot", "; example");
  const graph = {
    version: 1,
    title: "Navigation",
    nodes: ["Compass", "Heading", "Harbor"].map((id) => ({
      id,
      label: id,
      kind: "Exploration",
      detail: "Observed in configuration",
      source: "world.ini",
    })),
    edges: [
      { from: "Compass", to: "Heading", label: "sets" },
      { from: "Heading", to: "Harbor", label: "guides" },
    ],
    stale: ["world.ini"],
  };
  await writeFile(dir + "/gameatlas.graph.json", JSON.stringify(graph));
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Open project").click();
  await (await chooser).setFiles(dir);
  await expect(page.locator("nav section")).toContainText("Voyage");
  await page.getByText("Design map", { exact: true }).click();
  await expect(page.locator(".knowledge article")).toContainText("Compass");
  await expect(page.locator(".knowledge [role=alert]")).toContainText(
    "world.ini",
  );
  await page
    .locator(".kgDiagram button")
    .filter({ hasText: "Heading" })
    .click();
  await expect(page.locator(".knowledge article")).toContainText("Heading");
  await expect(page.locator(".kgPath")).toContainText("Harbor");
  await page.getByLabel("Find concepts").fill("Harbor");
  await expect(page.locator(".knowledge article")).toContainText("Harbor");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

import { spawn, execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { readFile, stat } from "node:fs/promises";
test("watch rebuilds a source change and the desktop bridge updates an open map", async ({
  page,
}, info) => {
  const cwd = info.outputPath("Orbit");
  await mkdir(cwd, { recursive: true });
  const cli = resolve("scripts/gameatlas.ts");
  execFileSync(process.execPath, [cli, "init", "--no-discovery"], { cwd });
  await writeFile(cwd + "/physics.txt", "low gravity");
  await writeFile(
    cwd + "/.gameatlas/build.mjs",
    `import {readFileSync} from "node:fs";
 console.log(JSON.stringify({version:1,title:"Orbit",nodes:[{id:"g",label:"Gravity",kind:"Force",detail:readFileSync("physics.txt","utf8"),source:"physics.txt"}],edges:[]}));`,
  );
  const watcher = spawn(
    process.execPath,
    [cli, "watch", "--builder", ".gameatlas/build.mjs"],
    { cwd },
  );
  try {
    const file = cwd + "/gameatlas.graph.json";
    await page.exposeFunction("graphRead", () => readFile(file, "utf8"));
    await page.exposeFunction(
      "graphStamp",
      async () => (await stat(file)).mtimeMs,
    );
    await page.addInitScript(() => {
      const api = window as unknown as {
        graphRead: () => Promise<string>;
        graphStamp: () => Promise<number>;
      };
      Object.assign(window, {
        isTauri: true,
        __TAURI_INTERNALS__: {
          async invoke(command: string, args: { path: string }) {
            switch (command) {
              case "projects":
                return ["/Orbit"];
              case "select_project":
                return "/Orbit";
              case "revision":
                return api.graphStamp();
              case "files":
                return [
                  { path: "project.godot", size: 5, modified: 1 },
                  {
                    path: "gameatlas.graph.json",
                    size: 200,
                    modified: await api.graphStamp(),
                  },
                ];
              case "asset":
                return args.path === "project.godot"
                  ? "; demo"
                  : api.graphRead();
              case "archive":
                return "";
              default:
                throw Error(command);
            }
          },
        },
      });
    });
    await page.goto("/");
    await expect(page.locator("nav section")).toContainText("Orbit");
    await page.getByText("Design map", { exact: true }).click();
    await expect(page.locator(".knowledge article")).toContainText(
      "low gravity",
    );
    await writeFile(cwd + "/physics.txt", "high gravity");
    await expect(page.locator(".knowledge article")).toContainText(
      "high gravity",
      { timeout: 9000 },
    );
  } finally {
    watcher.kill();
  }
});
