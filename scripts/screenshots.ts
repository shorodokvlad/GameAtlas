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
      Production: "production",
      "Development history": "history",
      "Design document": "design",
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
      if (file === "production")
        await page.getByRole("button", { name: "Board", exact: true }).click();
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
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((img) => img.decode()));
      });
      await page.screenshot({
        path: "docs/" + file + ".png",
        animations: "disabled",
      });
      if (file === "design") {
        await page
          .getByRole("button", { name: "Systems", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Coins", exact: true })
          .waitFor();
        await page.screenshot({
          path: "docs/systems.png",
          animations: "disabled",
        });
        await page
          .getByRole("button", { name: "Progression graph", exact: true })
          .click();
        await page
          .getByRole("region", { name: "Progression graph canvas" })
          .waitFor();
        await page.screenshot({
          path: "docs/graph.png",
          animations: "disabled",
        });
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
