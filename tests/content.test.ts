import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, identify } from "../src/content.ts";
import { classify, type Asset } from "../src/indexer.ts";
function asset(path: string, uses: string[] = []): Asset {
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
test("scene and folder priority, camel case and whole words", () => {
  for (const [path, group] of Object.entries({
    "Enemies/Slime.unity": "Locations",
    "Characters/Enemies/Knight.prefab": "Enemies",
    "DoubleJump.asset": "Abilities",
    "NPCController.cs": "Systems",
    "HealthUpgrade.asset": "Upgrades",
    "Bowling.png": "Unclassified",
    "FireSword.prefab": "Weapons",
  }))
    assert.equal(identify(asset("Assets/" + path), new Map()).group, group);
});
test("links provide evidence and only referenced matching art is folded into a prefab", () => {
  const img = asset("Assets/A/Bat.png"),
    other = asset("Assets/B/Bat.png"),
    script = asset("Assets/Enemy.cs"),
    prefab = asset("Assets/Bat.prefab", [img.path, script.path]);
  const data = catalog(
    new Map([img, other, script, prefab].map((a) => [a.path, a])),
  );
  assert.equal(data.get(prefab.path)?.group, "Enemies");
  assert.equal(data.get(prefab.path)?.image, img);
  assert.ok(data.has(other.path) && !data.has(img.path));
});
