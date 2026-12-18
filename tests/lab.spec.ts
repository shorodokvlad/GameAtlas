import { test, expect } from "@playwright/test";
test("play a sprite strip, compare images, detect duplicate chimes and preview audio", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Asset lab").click();
  const frame = page.getByRole("img", { name: "Sprite frame" });
  await expect(frame).toHaveAttribute("viewBox", "0 0 32 32");
  expect((await frame.boundingBox())!.width).toBeGreaterThan(220);
  await button("Next frame").click();
  await expect(frame).toHaveAttribute("viewBox", "32 0 32 32");
  await button("Play").click();
  await expect(frame).not.toHaveAttribute("viewBox", "32 0 32 32");
  await button("Pause").click();
  await page.getByLabel("Columns").fill("3");
  await expect(page.getByText("Frame 1 of 3")).toBeVisible();
  await button("Auto").click();
  await page
    .getByLabel("Earlier image")
    .setInputFiles({
      name: "old.png",
      mimeType: "image/png",
      buffer: await frame.screenshot(),
    });
  await expect(page.getByAltText("Previous revision")).toBeVisible();
  await button("Audit assets").click();
  await expect(page.locator(".lab")).toContainText("13 textures");
  await expect(
    page.getByRole("heading", { name: "Matching SHA-256" }),
  ).toHaveCount(1);
  await page.getByLabel("Media asset").selectOption("Assets/Sounds/Chime.wav");
  await expect(page.getByRole("img", { name: "Audio waveform" })).toBeVisible();
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).duration),
    )
    .toBe(1);
  await page.setViewportSize({ width: 390, height: 840 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
test("desktop compares a local Git image at the same path", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const id = "a".repeat(40),
      path = "Assets/Old.png";
    const bytes = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    );
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        async invoke(command: string, args: { id: string; path: string }) {
          switch (command) {
            case "projects":
              return ["/games/Atlas"];
            case "select_project":
              return "/games/Atlas";
            case "files":
              return [{ path, modified: 1, size: bytes.length }];
            case "revision":
              return 1;
            case "archive":
              return "";
            case "commits":
              return id + "\t2026-03-15T00:00:00Z\tFirst sprite";
            case "tree":
              return (
                "100644 blob " + id + "  " + bytes.length + "\t" + path + "\0"
              );
            case "historical":
              if (args.id !== id || args.path !== path)
                throw Error("Wrong image");
              return bytes.buffer;
            case "asset":
              return bytes.buffer;
            default:
              throw Error(command);
          }
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.locator("aside h2")).toHaveText("Old.png");
  await page.getByRole("button", { name: "Asset lab", exact: true }).click();
  await page.getByLabel("Git revision").selectOption("a".repeat(40));
  await expect(page.getByAltText("Previous revision")).toBeVisible();
});
