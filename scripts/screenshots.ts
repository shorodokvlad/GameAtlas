import { chromium } from "@playwright/test";
import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4397, strictPort: true },
});
try {
  const browser = await chromium.launch({ channel: process.env.CHROME });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
      reducedMotion: "reduce",
    });
    for (const [view, file] of Object.entries({
      Library: "preview",
      "Search project": "search",
      Overview: "overview",
      "Design map": "design-map",
      Production: "production",
      "Project graph": "architecture",
      "Game content": "content",
      "Asset lab": "assets",
      Blueprints: "blueprints",
      Playtests: "playtests",
      "Gameplay analysis": "gameplay",
      Dependencies: "dependencies",
      "World explorer": "world",
      "Development history": "history",
      "Project health": "health",
      "Design document": "design",
      Team: "team",
    })) {
      await page.goto("http://127.0.0.1:4397/", { waitUntil: "networkidle" });
      await page.locator("aside img").waitFor();
      if (view !== "Library")
        await page
          .locator("nav")
          .getByRole("button", { name: view, exact: true })
          .click();
      if (file === "search")
        await page
          .getByRole("dialog")
          .getByLabel("Search project")
          .fill("knight");
      if (file === "assets") await page.getByText("Frame 1 of 6").waitFor();
      if (file === "blueprints" || file === "design-map")
        await page.locator(".react-flow__edge-path").first().waitFor();
      if (file === "gameplay") {
        await page.getByText("Resource flows", { exact: true }).click();
        await page
          .getByLabel("Resource", { exact: true })
          .selectOption("InventoryManager.coins");
        await page.getByLabel("CollectBounty actions").fill("3");
        await page.getByLabel("BuyPotion actions").fill("2");
      }
      if (file === "architecture") {
        await page
          .locator(".archLegend")
          .getByText("1 inferred link")
          .waitFor();
        await page.locator(".react-flow__edge-path").first().waitFor();
      }
      if (file === "production")
        await page.getByRole("button", { name: "Board", exact: true }).click();
      if (file === "health")
        await page.getByText("Characters & enemies", { exact: true }).click();
      if (file === "team") {
        await page.getByLabel("Your name").fill("Alex");
        await page.getByText("Create workspace").click();
        await page.getByLabel("Member name").fill("Mira");
        await page.getByText("Add member").click();
        await page
          .getByLabel("Assign Polish shield animation")
          .selectOption("Mira");
        await page
          .getByLabel("Feedback asset")
          .selectOption({ label: "Assets/Art/Sprites/Ash Knight.png" });
        await page
          .getByLabel("Feedback", { exact: true })
          .fill(
            "Keep the shield silhouette readable against the forest background.",
          );
        await page.getByText("Post comment").click();
      }
      if (file === "design") {
        await page.locator(".chapters").getByText("Ash Knight").click();
        await page
          .getByLabel("Implementation status")
          .selectOption("Implemented");
        await page
          .getByLabel("Description", { exact: true })
          .fill("A wandering knight who guards the forest road and the Keep.");
        await page
          .getByLabel("Development notes", { exact: true })
          .fill("Review the shield animation.");
      }
      if (["dependencies", "world"].includes(file))
        await page.locator(".react-flow__edge-path").first().waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((img) => img.decode()));
      });
      await page.screenshot({
        path: "docs/" + file + ".png",
        animations: "disabled",
      });
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
