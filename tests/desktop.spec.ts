import { test, expect } from "@playwright/test";
test("desktop bridge restores the selected project, watches assets and isolates archives", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const roots = ["/games/A", "/games/B"];
    const id = "a".repeat(40);
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        async invoke(command: string, args: { root: string; data?: string }) {
          const root = args?.root;
          switch (command) {
            case "projects":
              return roots;
            case "select_project":
              return root;
            case "revision":
              return Number(localStorage.getItem("change"));
            case "files":
              return [
                {
                  path:
                    "Assets/" +
                    (localStorage.getItem("change") ? "New" : "Hero") +
                    ".cs",
                  modified: 1,
                  size: 12,
                },
              ];
            case "archive":
              if (args.data) localStorage.setItem(root, args.data);
              return localStorage.getItem(root) ?? "";
            case "commits":
              return id + "\t2026-03-15T00:00:00Z\tFirst level";
            case "tree":
              return "100644 blob " + id + "  10\tAssets/Hero.cs\0";
            default:
              throw Error(command);
          }
        },
      },
    });
  });
  await page.goto("/");
  const history = page
    .getByText("Development history", { exact: true })
    .first();
  await expect(page.locator("aside h2")).toHaveText("Hero.cs");
  await page.evaluate(() => localStorage.setItem("change", "1"));
  await expect(page.locator("aside h2")).toHaveText("New.cs");
  await history.click();
  await page.getByText("Git commits (1)").click();
  await expect(page.locator(".diff h2")).toContainText("First level");
  await page.getByText("Capture snapshot").click();
  await expect(page.locator(".diff h2")).toHaveText("Snapshot 1");
  const design = page.getByRole("button", {
    name: "Design document",
    exact: true,
  });
  const description = page.getByLabel("Description", { exact: true });
  await design.click();
  await description.fill("Project A only");
  const production = page.getByRole("button", {
    name: "Production",
    exact: true,
  });
  await production.click();
  await page.getByText("New task").click();
  await page.getByLabel("Task title").fill("Private test task");
  await page.getByText("Save task").click();
  await page.getByLabel("Recent projects").selectOption("/games/B");
  await expect(page.locator("nav section b")).toHaveText("B");
  await design.click();
  await expect(description).toHaveValue("");
  await production.click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await expect(page.locator(".task")).toHaveCount(0);
  await history.click();
  await expect(page.getByText(/Capture your first snapshot/)).toBeVisible();
  await page.locator("nav").getByText("Overview", { exact: true }).click();
  await page.locator(".ovLine").filter({ hasText: "/games/A" }).click();
  await expect(page.locator(".ovStats")).toContainText("0 of 1 complete");
  await page.reload();
  await expect(page.locator("nav section b")).toHaveText("A");
  await design.click();
  await expect(description).toHaveValue("Project A only");
  await production.click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await expect(page.locator(".task")).toContainText("Private test task");
  await history.click();
  await expect(page.locator(".diff h2")).toHaveText("Snapshot 1");
});
