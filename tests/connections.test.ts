import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connections } from "../src/knowledge/connections.ts";
import { parseKnowledge } from "../src/knowledge/validate.ts";
const example = (name: string) =>
  parseKnowledge(readFileSync("docs/examples/" + name + ".json", "utf8"));

test("report directed cross-system links and their guards without duplicating graph edges", () => {
  const g = example("workshop");
  const result = connections(g);
  assert.equal(result.links.length, 1);
  assert.equal(result.links[0].fromSystem, "craft");
  assert.equal(result.links[0].toSystem, "districts");
  assert.equal(result.conditions[0].owner, "relationship");
  assert.equal(result.conditions[0].comparison.value, 2);
  assert.equal(g.relationships.length, 1);
});

test("shared evidence and nested conditions give leads even before a relationship is modeled", () => {
  const g = example("rhythm");
  assert.deepEqual(connections(g), {
    links: [],
    conditions: [],
    sharedEvidence: [],
  });
  g.systems.push({ id: "effects", name: "Effects" });
  g.entities[1].system = "effects";
  g.relationships = [];
  const result = connections(g);
  assert.deepEqual(
    result.conditions.map((c) => c.path),
    ["when.all.0.any.0", "when.all.0.any.1", "when.all.1.not"],
  );
  assert.deepEqual(result.sharedEvidence, [
    { file: "music/mixer.lua", systems: ["effects", "performance"] },
  ]);
  assert.equal(result.links.length, 0);
});
