import { test } from "node:test";
import assert from "node:assert/strict";
import { neighborhood } from "../src/graph.ts";
import type { Asset } from "../src/indexer.ts";
function entry(path: string, uses: string[], usedBy: string[]): Asset {
  return {
    path,
    uses,
    usedBy,
    kind: "Other",
    unknown: [],
    read: async () => new Blob(),
    size: 0,
    modified: 0,
  };
}
const root = entry("sprite", [], ["player", "item"]);
const map = new Map(
  [
    root,
    entry("player", ["sprite", "scene"], ["scene"]),
    entry("item", ["sprite"], ["scene"]),
    entry("scene", ["player", "item"], ["player"]),
  ].map((a) => [a.path, a]),
);
test("shared dependencies and cycles retain directed edges without duplicating nodes", () => {
  const g = neighborhood(map, root, 2);
  assert.deepEqual(
    g.points.map((p) => p.level),
    [0, -1, -1, -2],
  );
  assert.equal(g.edges.length, 5);
  assert.deepEqual(g.edges[0], { source: "player", target: "sprite" });
  assert.equal(neighborhood(map, root, 1).points.length, 3);
});
test("limit wide lanes and flag partial views", () => {
  const g = neighborhood(map, root, 1, 1);
  assert.equal(g.truncated, true);
  assert.equal(g.points.length, 2);
});
