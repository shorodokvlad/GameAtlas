import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("edit generated profiles, rescan, filter and export the complete design", async ({
  page,
}) => {
  await page.goto("/");
  const view = page.getByRole("button", {
    name: "Design document",
    exact: true,
  });
  await view.click();
  await page.locator(".chapters").getByText("Ash Knight").click();
  await page.getByLabel("Implementation status").selectOption("Implemented");
  await page
    .getByLabel("Description", { exact: true })
    .fill("A wandering knight who guards the forest road and the Keep.");
  await page
    .getByLabel("Development notes", { exact: true })
    .fill("Review the shield animation.");
  await page.getByTitle("Refresh", { exact: true }).click();
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
    /wandering/,
  );
  if (process.env.DESIGN_PREVIEW)
    await page.screenshot({ path: process.env.DESIGN_PREVIEW });
  await page.getByLabel("Filter by status").selectOption("Implemented");
  await expect(page.locator(".chapters span")).toHaveCount(1);
  const pending = page.waitForEvent("download");
  await page.getByText("Export Markdown").click();
  const text = await readFile(await (await pending).path(), "utf8");
  expect(text).toContain("wandering knight");
  expect(text).toContain("Moss Slime");
  expect(text).not.toContain("shield animation");
  await page.reload();
  await view.click();
  await page.locator(".chapters").getByText("Ash Knight").click();
  await expect(
    page.getByLabel("Development notes", { exact: true }),
  ).toHaveValue(/shield animation/);
  await page
    .locator("article")
    .getByText("Assets/Scenes/Forest.unity")
    .first()
    .click();
  await expect(page.locator("article h2")).toHaveText("Forest");
});
