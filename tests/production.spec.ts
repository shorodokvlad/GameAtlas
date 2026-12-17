import { test, expect } from "@playwright/test";
test("plan a release, drag a task, reopen it and inspect linked artwork", async ({
  page,
}) => {
  await page.goto("/");
  const prod = page.getByRole("button", { name: "Production", exact: true });
  await prod.click();
  await page.getByText("New milestone").click();
  await page.getByLabel("Milestone name").fill("Test build");
  await page.getByLabel("Release version").fill("0.4.0");
  await page.getByLabel("Target date").fill("2030-01-01");
  await page.getByText("Save milestone").click();
  const milestone = page
    .locator(".summaryGrid section")
    .filter({ hasText: "Test build" });
  await expect(milestone.getByText("Mark released")).toBeDisabled();
  await milestone.getByText("View tasks").click();
  await page.getByText("New task").click();
  await page.getByLabel("Task title").fill("Polish sword");
  await page
    .getByRole("combobox", { name: "Feature", exact: true })
    .fill("Swordplay");
  await page
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("High");
  await page.getByLabel("Due date").fill("2020-01-01");
  await page
    .getByLabel("Linked asset")
    .selectOption({ label: "Assets/Art/Sprites/Sunblade.png" });
  await page.getByText("Save task").click();
  const task = page.locator(".task").filter({ hasText: "Polish sword" });
  await expect(task).toContainText("Overdue");
  await task.dragTo(page.getByRole("region", { name: "Done" }), {
    sourcePosition: { x: 12, y: 12 },
    targetPosition: { x: 20, y: 60 },
  });
  await expect(page.getByRole("region", { name: "Done" })).toContainText(
    "Polish sword",
  );
  await page.getByText("Milestones", { exact: true }).click();
  await milestone.getByText("Mark released").click();
  await expect(milestone.getByText("Released", { exact: true })).toBeVisible();
  await page.reload();
  await prod.click();
  await page.getByText("Swordplay", { exact: true }).click();
  await expect(page.locator(".task")).toHaveCount(1);
  await task.getByText("Polish sword").click();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Review");
  await page.getByText("Save task").click();
  await page.getByText("Milestones", { exact: true }).click();
  await expect(milestone.getByText("Mark released")).toBeDisabled();
  await milestone.getByText("View tasks").click();
  await task.getByText("Sunblade.png").click();
  await expect(page.locator("aside h2")).toHaveText("Sunblade.png");
  await page.getByText("Create task").click();
  await expect(
    page.getByLabel("Linked asset").locator("option:checked"),
  ).toHaveText("Assets/Art/Sprites/Sunblade.png");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
