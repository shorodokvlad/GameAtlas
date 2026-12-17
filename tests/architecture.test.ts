import { test } from "node:test";
import assert from "node:assert/strict";
import {
  architecture,
  clusters,
  impact,
  inspectScripts,
} from "../src/architecture.ts";
import { classify, type Asset } from "../src/indexer.ts";
function file(path: string, text = "", uses: string[] = []): Asset {
  return {
    path,
    kind: classify(path),
    size: text.length,
    modified: 0,
    read: async () => new Blob([text]),
    uses,
    usedBy: [],
    unknown: [],
  };
}
function project(...files: Asset[]) {
  return new Map(files.map((a) => [a.path, a]));
}
test("script hints skip comments, literals, ambiguous declarations and self links", async () => {
  const source = file(
    "Hero.cs",
    'class Hero : Actor { Actor a; Duplicate b; /* Fake */ string x="Fake"; // Fake\n}',
  );
  const assets = project(
    source,
    file("Base.cs", "class Actor {}"),
    file("A.cs", "class Duplicate {}"),
    file("B.cs", "class Duplicate {}"),
    file("Fake.cs", "interface Fake {}"),
  );
  const model = architecture(assets, await inspectScripts(assets));
  assert.deepEqual(model.edges, [
    { source: "Hero.cs", target: "Base.cs", symbol: "Actor" },
  ]);
  assert.deepEqual(source.uses, []);
  assert.equal(architecture(assets).edges.length, 0);
});
test("cycles terminate, shared paths count once and script uncertainty propagates", async () => {
  const assets = project(
    file("Manager.cs", "class Manager {}"),
    file("Actor.cs", "class Actor { Manager m; }"),
    file("Hero.prefab", "", ["Actor.cs", "Town.unity"]),
    file("Town.unity", "", ["Hero.prefab", "Actor.cs"]),
  );
  const model = architecture(assets, await inspectScripts(assets));
  const routes = impact(model, "Manager.cs");
  assert.equal(routes.size, 3);
  assert.deepEqual(routes.get("Town.unity"), {
    via: "Actor.cs",
    depth: 2,
    inferred: true,
  });
  assert.equal(impact(model, "Town.unity").size, 1);
  for (const byGame of [true, false]) {
    const c = clusters(model, byGame);
    assert.equal([...c.groups.values()].flat().length, 4);
    assert.equal(
      c.pairs.reduce((n, p) => n + p.count, 0),
      model.edges.length,
    );
  }
});
test("does not read oversized scripts or other assets and reports unreadable scripts", async () => {
  const big = file("Big.cs"),
    image = file("Texture.png"),
    broken = file("Broken.cs");
  big.size = 3 * 1024 * 1024;
  let reads = 0;
  for (const a of [big, image, broken])
    a.read = async () => {
      reads++;
      throw Error("offline");
    };
  const result = await inspectScripts(project(big, image, broken));
  assert.equal(reads, 1);
  assert.deepEqual(result.skipped, ["Big.cs", "Broken.cs"]);
});
