import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inspectGameplay,
  withReport,
  projectBalance,
  hints,
} from "../src/gameplay.ts";
import { scan, type Source } from "../src/indexer.ts";
function file(path: string, text: string): Source {
  return {
    path: "Assets/" + path,
    size: text.length,
    modified: 0,
    read: async () => new Blob([text]),
  };
}
test("resource projections preserve signs, ignore comments and keep variable costs unknown", () => {
  const actions = hints(
    "Wallet.cs",
    '// gold += 1;\nvoid Collect(){ gold += 10; }\nvoid Spend(){gold -= 4; gold -= cost;} string s="gold += 99;"',
  ).filter((f) => f.amount !== null || f.kind === "subtract");
  assert.equal(actions.length, 3);
  assert.equal(actions[0].line, 2);
  assert.equal(projectBalance(5, actions, [2, 3, 0]), 13);
  assert.equal(projectBalance(5, actions, [2, 3, 1]), null);
});
test("quest links use field direction and skip unrelated GUIDs", async () => {
  const id = "a".repeat(32),
    ref = "{guid: " + id + "}";
  const index = await scan([
    file("Start.asset", "coinReward: 5\nnextQuest: " + ref + "\nicon: " + ref),
    file("End.asset", ""),
    file("End.asset.meta", "guid: " + id),
    file("Bonus.asset", "requiredQuests:\n- " + ref),
  ]);
  const r = await inspectGameplay(index.assets);
  assert.deepEqual(
    r.steps.map((s) => [s.from, s.to]),
    [
      ["Assets/End.asset", "Assets/Bonus.asset"],
      ["Assets/Start.asset", "Assets/End.asset"],
    ],
  );
  assert.equal(r.results[0].amount, 5);
});
test("Roslyn reports must match script fingerprints and valid positions", async () => {
  const { assets } = await scan([
    file("Hero.cs", "class Hero {int health=10;}"),
  ]);
  const r = await inspectGameplay(assets);
  const report = {
    format: "gameatlas-roslyn-1",
    hashes: Object.fromEntries(r.hashes),
    facts: r.results,
  };
  assert.equal(withReport(r, JSON.stringify(report))[0].source, "Roslyn");
  assert.throws(() => withReport(r, JSON.stringify({ ...report, hashes: {} })));
  assert.throws(() =>
    withReport(r, JSON.stringify({ ...report, facts: [{}] })),
  );
});
