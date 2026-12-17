import { test } from "node:test";
import assert from "node:assert/strict";
import { documentEntries, markdown, blank } from "../src/design.ts";
import { classify, type Asset } from "../src/indexer.ts";
function entry(path: string, guid: string, uses: string[] = []): Asset {
  return {
    path,
    guid,
    kind: classify(path),
    uses,
    usedBy: [],
    unknown: [],
    size: 0,
    modified: 0,
    read: async () => new Blob(),
  };
}
const hero = entry("Assets/Hero.prefab", "hero", ["Assets/Hero.png"]);
const image = entry("Assets/Hero.png", "sprite");
const scene = entry("Assets/Forest.unity", "scene", [hero.path]);
const build = (...assets: Asset[]) =>
  documentEntries(new Map(assets.map((a) => [a.path, a])));
test("document pairs artwork and links profiles with their scenes", () => {
  const entries = build(hero, image, scene);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0].scenes, [scene.path]);
  assert.deepEqual(entries[1].contents, [hero.path]);
  assert.equal(entries[0].image, image);
});
test("notes follow unique GUIDs across renames without merging duplicates", () => {
  const renamed = entry("Assets/Knight.prefab", hero.guid!);
  assert.equal(build(renamed)[0].id, build(hero)[0].id);
  assert.equal(new Set(build(hero, renamed).map((e) => e.id)).size, 2);
});
test("Markdown keeps internal notes private by default and escapes markup", () => {
  const entries = build(hero);
  const notes = {
    [entries[0].id]: {
      ...blank,
      description: "<img> [x](url)",
      notes: "secret",
    },
  };
  const text = markdown("Demo", entries, notes);
  assert.match(text, /&lt;img&gt;/);
  assert.ok(!text.includes("secret") && !text.includes("[x](url)"));
  assert.ok(markdown("Demo", entries, notes, true).includes("secret"));
});
