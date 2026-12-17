import { test } from "node:test";
import assert from "node:assert/strict";
import { scan, type Source } from "../src/indexer.ts";
import { analyze } from "../src/analysis.ts";
function fixture() {
  const files: Source[] = [];
  function file(path: string, data: string) {
    files.push({
      path: "Assets/" + path,
      modified: 0,
      size: data.length,
      read: async () => new Blob([data]),
    });
  }
  function add(path: string, id: string, data = "") {
    file(path, data);
    file(path + ".meta", "guid: " + id.repeat(32));
  }
  return { files, file, add };
}
const ref = (id: string) => "{fileID: 1, guid: " + id.repeat(32) + "}";
test("progression honors explicit fields, ignores unrelated links and contains cycles", async () => {
  const { add, files } = fixture();
  add("Upgrades/Base.asset", "a");
  add(
    "Upgrades/Jump.asset",
    "b",
    "prerequisites:\n- " + ref("a") + "\nicon: " + ref("c"),
  );
  add("Upgrades/Loop.asset", "c", "requires: " + ref("c"));
  const i = await scan(files);
  const result = analyze(await scan(files, i));
  assert.equal(result.levels.get("Assets/Upgrades/Jump.asset"), 1);
  assert.ok(!result.levels.has("Assets/Upgrades/Loop.asset"));
});
test("orphan metadata provides evidence while package links and folder metadata stay separate", async () => {
  const { add, file, files } = fixture();
  file("Lost.png.meta", "guid: " + "a".repeat(32));
  file("Empty.meta", "folderAsset: yes\nguid: " + "b".repeat(32));
  add("Level.unity", "c", ref("a") + "\n" + ref("d"));
  add("Resources/A.png", "e");
  add("B.png", "f");
  const r = analyze(await scan(files));
  assert.equal(r.missing.size, 1);
  assert.deepEqual(
    r.unresolved.map((x) => x.missing),
    [["Assets/Lost.png"], undefined],
  );
  assert.deepEqual(
    r.unused.map((a) => a.path),
    ["Assets/B.png"],
  );
});
test("assets with ambiguous ownership are never unused candidates", async () => {
  const { files, add } = fixture();
  add("First.png", "a");
  add("Second.png", "a");
  const report = analyze(await scan(files));
  assert.equal(report.unused.length, 0);
});
