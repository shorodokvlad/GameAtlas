import { parseKnowledge } from "../src/knowledge/validate.ts";
import { ZodError } from "zod";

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

test("resolve cross-system links regardless of order and allow feedback loops", () => {
  const data = workshop();
  data.entities.reverse();
  data.relationships.push({
    ...data.relationships[0],
    id: "return",
    type: "feeds",
    from: "annex",
    to: "forge",
  });
  for (const example of [data, rhythm()])
    assert.deepEqual(parseKnowledge(JSON.stringify(example)), example);
});
test("report exact paths for broken references and duplicate records", () => {
  const data = workshop();
  data.systems.push(data.systems[0]);
  data.entities.push(data.entities[0]);
  data.entities[1].system = "missing";
  data.entities[1].properties.push(data.entities[1].properties[0]);
  data.relationships.push({
    ...data.relationships[0],
    from: "missing",
    to: "missing",
  });
  data.relationships[0].when.entity = "missing";
  assert.throws(
    () => parseKnowledge(JSON.stringify(data)),
    (e: unknown) => {
      assert.ok(e instanceof ZodError);
      const paths = e.issues.map((i) => i.path.join("."));
      for (const path of [
        "systems.2.id",
        "entities.2.id",
        "entities.1.system",
        "entities.1.properties.1.name",
        "relationships.1.id",
        "relationships.1.from",
        "relationships.1.to",
        "relationships.0.when.entity",
      ])
        assert.ok(paths.includes(path), path);
      return true;
    },
  );
});
test("nested comparisons must use a declared property of the right type", () => {
  for (const patch of [
    { property: "missing" },
    { operator: ">" },
    { value: 1 },
  ]) {
    const data = rhythm();
    Object.assign(data.entities[1].when.all[1].not, patch);
    assert.throws(() => parseKnowledge(JSON.stringify(data)), ZodError);
  }
});
test("reject excessive input and invalid JSON before recursive validation", () => {
  assert.throws(() => parseKnowledge(" ".repeat(4194305)), /4 MiB/);
  assert.throws(
    () => parseKnowledge("[".repeat(200) + "0" + "]".repeat(200)),
    /nesting/,
  );
  assert.throws(() => parseKnowledge("{"), SyntaxError);
});
