import { test } from "node:test";
import assert from "node:assert/strict";
import { scan, type Source } from "../src/indexer.ts";
const a = "a".repeat(32),
  b = "b".repeat(32);
const file = (path: string, text = "", modified = 0): Source => ({
  path,
  size: text.length,
  modified,
  read: async () => new Blob([text]),
});
test("links direct references in both directions and keeps external GUIDs separate", async () => {
  const index = await scan([
    file("ProjectSettings/ProjectVersion.txt", "m_EditorVersion: 6000.1"),
    file("Assets/A.png"),
    file("Assets/A.png.meta", "guid: " + a),
    file(
      "Assets/B.prefab",
      "guid: " +
        a +
        "\nguid: " +
        a +
        "\nguid: " +
        b +
        "\nguid: 0000000000000000f000000000000000",
    ),
    file("Library/no.prefab"),
  ]);
  assert.equal(index.version, "6000.1");
  assert.equal(index.assets.size, 2);
  assert.deepEqual(index.assets.get("Assets/A.png")?.usedBy, [
    "Assets/B.prefab",
  ]);
  assert.deepEqual(index.assets.get("Assets/B.prefab")?.uses, ["Assets/A.png"]);
  assert.deepEqual(index.assets.get("Assets/B.prefab")?.unknown, [b]);
});
test("ambiguous GUIDs cannot produce false links", async () => {
  const index = await scan(
    ["A", "B"]
      .flatMap((n) => [
        file("Assets/" + n),
        file("Assets/" + n + ".meta", "guid: " + a),
      ])
      .concat(file("Assets/X.unity", "guid: " + a)),
  );
  assert.equal(index.assets.get("Assets/X.unity")?.uses.length, 0);
  assert.match(index.warnings.join(" "), /Duplicate GUID/);
});
test("incremental scans reuse unchanged YAML and remove stale links", async () => {
  let reads = 0;
  const scene = {
    ...file("Assets/X.unity"),
    read: async () => {
      reads++;
      return new Blob(["guid: " + a]);
    },
  };
  const first = await scan([
    scene,
    file("Assets/A"),
    file("Assets/A.meta", "guid: " + a),
  ]);
  const second = await scan([scene], first);
  assert.equal(reads, 1);
  assert.deepEqual(second.assets.get(scene.path)?.unknown, [a]);
  const third = await scan([file(scene.path, "guid: " + b, 1)], second);
  assert.deepEqual(third.assets.get(scene.path)?.unknown, [b]);
});
test("ignores hidden files and never reads image content while indexing", async () => {
  let read = false;
  const idx = await scan([
    file("Assets/.cache/a"),
    {
      ...file("Assets/ui.png"),
      read: async () => {
        read = true;
        return new Blob();
      },
    },
  ]);
  assert.equal(read, false);
  assert.equal(idx.assets.size, 1);
  await assert.rejects(scan([file("README.md")]), /Unity project/);
});
