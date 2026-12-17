import { test } from "node:test";
import assert from "node:assert/strict";
import { inventory, scenesIn } from "../src/world.ts";
import { classify, type Asset } from "../src/indexer.ts";
function file(path: string, ...uses: string[]): Asset {
  return {
    path,
    kind: classify(path),
    uses,
    usedBy: [],
    unknown: [],
    read: async () => new Blob(),
    size: 0,
    modified: 0,
  };
}
const a = file("Forest.unity", "A.prefab", "Keep.unity", "B.prefab");
const assets = new Map(
  [
    a,
    file("Keep.unity", "A.prefab", "Key.png"),
    file("Hidden.unity", "A.prefab"),
    file("A.prefab", "B.prefab", "Hero.png"),
    file("B.prefab", "A.prefab", "Hero.png"),
    file("Hero.png"),
    file("Key.png"),
  ].map((f) => [f.path, f]),
);
test("shared prefabs never create scene links", () =>
  assert.deepEqual(
    scenesIn(assets).map((s) => s.targets),
    [["Keep.unity"], [], []],
  ));
test("nested inventory stops at scene boundaries and deduplicates cycles", () =>
  assert.deepEqual(
    inventory(a, assets).map((r) => [r.asset.path, r.via]),
    [
      ["A.prefab", a.path],
      ["B.prefab", a.path],
      ["Hero.png", "A.prefab"],
    ],
  ));
