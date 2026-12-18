import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsonSchema, knowledgeSchema } from "../src/knowledge/schema.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const workshop = () => read("docs/examples/workshop.json");
const rhythm = () => read("docs/examples/rhythm.json");

test("published JSON Schema matches the runtime structural contract", () => {
  assert.deepEqual(read("schemas/game-knowledge.v1.json"), jsonSchema());
});
test("different project vocabularies and nested conditions round-trip unchanged", () => {
  for (const data of [workshop(), rhythm()])
    assert.deepEqual(knowledgeSchema.parse(data), data);
});
test("reject unknown versions, extra fields, empty rules and unsupported evidence", () => {
  const data = workshop();
  const invalid = () =>
    assert.equal(knowledgeSchema.safeParse(data).success, false);
  assert.equal(
    knowledgeSchema.safeParse({ ...data, version: 2 }).success,
    false,
  );
  assert.equal(
    knowledgeSchema.safeParse({ ...data, unknown: true }).success,
    false,
  );
  const link = data.relationships[0];
  for (const when of [
    { any: [] },
    { all: [] },
    { ...link.when, operator: "=" },
    { not: link.when, all: [link.when] },
  ]) {
    link.when = when;
    invalid();
  }
  link.when = workshop().relationships[0].when;
  for (const evidence of [
    [],
    [{ confidence: "inferred", file: "a" }],
    ...[
      { line: 0 },
      { pointer: "bad" },
      { pointer: "/~3" },
      { file: "../doc" },
      { file: "a/../doc" },
      { file: "/outside" },
      { file: "C:/file" },
    ].map((item) => [{ confidence: "observed", file: "rules.json", ...item }]),
  ]) {
    link.evidence = evidence;
    invalid();
  }
});
