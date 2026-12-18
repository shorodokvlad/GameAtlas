import { test } from "node:test";
import assert from "node:assert/strict";
import { activity, layout, overview, widgets } from "../src/overview.ts";
import { newTask } from "../src/production.ts";
import { scan } from "../src/indexer.ts";
import { snapshot } from "../src/history.ts";
test("score counts unresolved references and late work, excludes completed work and unsupported data", async () => {
  const index = await scan([
    {
      path: "Assets/Hero.cs",
      modified: 1,
      size: 10,
      read: async () => new Blob(),
    },
  ]);
  const task = { ...newTask(), due: "2026-02-01" };
  const plan = {
    tasks: [task, { ...task, status: "Done" as const }],
    milestones: [],
  };
  const asset = index.assets.get("Assets/Hero.cs")!;
  asset.unknown = ["missing"];
  const result = overview(index, plan, "2026-02-02");
  assert.equal(result.score, 88);
  assert.equal(result.stats.percent, 50);
  assert.equal(result.codeBytes, 10);
  asset.unknown = Array(20).fill("unknown");
  assert.equal(overview(index, plan, "2026-02-01").score, 58);
  assert.equal(overview({ ...index, engine: "Unreal" }, plan).score, null);
  assert.equal(overview(index).score, null);
});
test("activity compares adjacent snapshots and never counts a lone baseline", () => {
  const a = snapshot(new Map(), "a", 0);
  const b = {
    ...a,
    title: "b",
    files: [{ path: "a", stamp: "1", category: "Other", locations: [] }],
  };
  assert.equal(activity([a]).length, 0);
  assert.deepEqual(
    activity([a, b, a]).map((x) => x.files[0].status),
    ["Added", "Removed"],
  );
  assert.deepEqual(layout('["Activity","Activity"]'), ["Activity"]);
  assert.deepEqual(layout("bad"), widgets);
});
