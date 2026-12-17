import { test, expect } from "@playwright/test";
test("Unity view shows live objects, handles selection acknowledgements and disconnects", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let id = "",
      response = "";
    const part = {
      type: "Transform",
      fields: [
        { name: "m_LocalPosition.x", value: "3.5" },
        { name: "m_LocalPosition.y", value: "1.2" },
      ],
    };
    const node = {
      id: 0,
      name: "Forest",
      scene: "Assets/Scenes/Forest.unity",
      active: true,
      parent: -1,
      components: [part],
    };
    const snapshot = {
      version: "6000.7.0f1",
      scenes: 1,
      issues: 2,
      selected: "Assets/Items/Sunblade.asset",
      scriptable: {
        type: "WeaponData",
        fields: [{ name: "damage", value: "17" }],
      },
      nodes: [
        node,
        {
          ...node,
          id: 1,
          name: "Ash Knight",
          parent: 0,
          components: [
            part,
            {
              type: "Actor",
              fields: [
                { name: "maxHealth", value: "100" },
                { name: "moveSpeed", value: "6.5" },
                { name: "weapon", value: "Sunblade" },
                { name: "shield", value: "Broken reference", broken: true },
              ],
            },
          ],
        },
        { ...node, id: 2, name: "Sword socket", parent: 1, active: false },
        {
          ...node,
          id: 3,
          name: "Moss Slime",
          parent: 0,
          components: [
            part,
            { type: "Missing script", missing: true, fields: [] },
          ],
        },
      ],
    };
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        async invoke(
          command: string,
          a: { path: string; node: number; key: string; known: string },
        ) {
          switch (command) {
            case "projects":
              return ["/games/Demo"];
            case "select_project":
              return "/games/Demo";
            case "files":
              return [
                { path: "Assets/Items/Sunblade.asset", size: 10, modified: 1 },
              ];
            case "asset":
              return new ArrayBuffer(0);
            case "revision":
              return 1;
            case "archive":
            case "commits":
              return "";
            case "playtest":
              return {
                active: true,
                id: "abc",
                started: "2026-02-01",
                samples: [
                  {
                    scene: "Forest",
                    actor: 2,
                    x: 0,
                    y: 0,
                    z: 0,
                    t: 1,
                    hp: 0,
                    coins: 0,
                    quests: 0,
                    healthKnown: false,
                    coinsKnown: false,
                    questsKnown: false,
                    fps: 60,
                  },
                ],
              };
            case "editor_poll":
              if (localStorage.getItem("offline"))
                throw Error("Unity stopped responding");
              return {
                pulse: { id, response },
                key: "demo/1",
                snapshot: a.known === "demo/1" ? null : snapshot,
              };
            case "editor_select":
              if (a.key !== "demo/1") throw Error("Stale");
              id = crypto.randomUUID();
              response =
                "Selected " +
                (a.node === -1 ? a.path : snapshot.nodes[a.node].name);
              return id;
            default:
              throw Error(command);
          }
        },
      },
    });
  });
  await page.goto("/");
  await page.getByText("Select in Unity").click();
  await expect(page.getByRole("status")).toContainText(
    "Selected Assets/Items/Sunblade.asset",
  );
  await page.getByRole("button", { name: "Unity Editor", exact: true }).click();
  await page.getByText("Ash Knight", { exact: true }).click();
  await expect(page.locator(".editorDetail")).toContainText("Broken reference");
  if (process.env.UNITY_PREVIEW)
    await page.screenshot({ path: process.env.UNITY_PREVIEW });
  await page.getByText("Select in Unity").click();
  await expect(page.getByRole("status")).toHaveText("Selected Ash Knight");
  await page.getByText("Issues (2)").click();
  await expect(page.getByText("Sword socket")).toHaveCount(0);
  await page.getByText("Moss Slime").click();
  await expect(page.locator(".editorDetail")).toContainText("Missing script");
  await page.getByText("Issues (2)").click();
  await page.getByText("Assets/Items/Sunblade.asset").click();
  await expect(page.locator(".editorDetail")).toContainText("damage");
  await page.evaluate(() => localStorage.setItem("offline", "1"));
  await expect(page.getByRole("status")).toContainText(
    "Unity stopped responding",
  );
  await expect(page.locator(".hierarchy")).toHaveCount(0);
  await page.getByRole("button", { name: "Playtests", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Recording in Unity");
  await expect(page.getByRole("row", { name: /Deaths/ })).toContainText("N/A");
});
