import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("compare, export and reopen recordings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Playtests", exact: true }).click();
  await expect(
    page.getByRole("row", { name: /Deaths/ }).locator("td"),
  ).toHaveText(["1", "3", "-2"]);
  await page.getByLabel("Projection").selectOption("z");
  await expect(
    page.getByRole("img", { name: /Movement heatmap/ }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Export session").click();
  const data = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  expect(data.samples.length).toBe(180);
  const upload = page.locator(".playtests input[type=file]");
  await upload.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  data.id = "new";
  data.samples = data.samples.slice(0, 20);
  await upload.setInputFiles({
    name: "run.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(
    page.getByRole("img", { name: /Movement heatmap for 20 samples/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
