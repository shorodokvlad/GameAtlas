import { test, expect, type Page } from "@playwright/test";
async function share(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByText("Export workspace").click();
  return (await download).path();
}
async function start(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Team", exact: true }).click();
}
test("two teammates exchange feedback and resolve competing production assignments", async ({
  page,
  browser,
}) => {
  await start(page);
  await page.getByLabel("Your name").fill("Alex");
  await page.getByText("Create workspace").click();
  await page.getByLabel("Member name").fill("Mira");
  await page.getByText("Add member").click();
  const first = await share(page);
  const peer = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    await start(peer);
    await peer.locator(".team input[type=file]").setInputFiles(first);
    await peer.getByLabel("Join as").selectOption("Mira");
    await peer.getByText("Join and replace plan").click();
    await peer
      .getByLabel("Feedback", { exact: true })
      .fill("Make the rim brighter");
    await peer.getByText("Post comment").click();
    await peer
      .getByLabel("Assign Polish shield animation")
      .selectOption("Mira");
    const incoming = await share(peer);
    await page.getByRole("button", { name: "Production", exact: true }).click();
    await page.getByRole("button", { name: "Board", exact: true }).click();
    await page.getByLabel("Edit Polish shield animation").click();
    await page.getByRole("combobox", { name: "Assignee" }).selectOption("Alex");
    await page.getByText("Save task").click();
    await page.getByRole("button", { name: "Team", exact: true }).click();
    await page.locator(".team input[type=file]").setInputFiles(incoming);
    await expect(page.getByText("Apply merge")).toBeDisabled();
    await page.getByText("Keep incoming", { exact: false }).first().click();
    await page.getByText("Apply merge").click();
    await page.reload();
    await page.getByRole("button", { name: "Team", exact: true }).click();
    await expect(page.getByLabel("Assign Polish shield animation")).toHaveValue(
      "Mira",
    );
    await expect(page.getByText("Make the rim brighter")).toBeVisible();
    await page.getByRole("button", { name: "Resolve", exact: true }).click();
    await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 840 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
  } finally {
    await peer.close();
  }
});
