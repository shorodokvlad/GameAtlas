import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseKnowledge } from "../src/knowledge/validate.ts";
import { checkEvidence } from "../scripts/check-evidence.ts";

test("validate entity, property and link evidence against a source snapshot", () => {
  const root = mkdtempSync(join(tmpdir(), "evidence-"));
  writeFileSync(
    join(root, "moves.json"),
    '{"a/b":{"~power":[0,false,null]}}\n',
  );
  writeFileSync(join(root, "controller.cs"), "first\r\nsecond\r\n");
  const observed = {
    file: "moves.json",
    confidence: "observed",
    pointer: "/a~1b/~0power/0",
  };
  const data = parseKnowledge(
    JSON.stringify({
      version: 1,
      project: { name: "Motion", id: "game" },
      systems: [{ id: "s", name: "Flow" }],
      entities: [
        {
          id: "a",
          system: "s",
          name: "Move",
          type: "Action",
          evidence: [observed],
          properties: [{ name: "power", value: 0, evidence: [observed] }],
        },
      ],
      relationships: [
        {
          id: "r",
          from: "a",
          to: "a",
          type: "repeats",
          evidence: [
            { file: "controller.cs", confidence: "observed", line: 2 },
          ],
        },
      ],
    }),
  );
  const run = () => checkEvidence(root, data);
  assert.equal(run(), 2);
  const ref = data.entities[0].properties![0].evidence![0];
  for (const token of ["length", "00", "3", "constructor"]) {
    ref.pointer = "/a~1b/~0power/" + token;
    assert.throws(run, /Missing JSON pointer/);
  }
  ref.pointer = "/a~1b/~0power/2";
  assert.equal(run(), 2);
  const source = data.relationships[0].evidence[0];
  source.line = 3;
  assert.throws(run, /Missing line/);
  source.file = "absent";
  assert.throws(run, /absent/);
  source.file = ".gameatlas/model.json";
  assert.throws(run, /Hidden/);
  if (process.platform !== "win32") {
    symlinkSync("controller.cs", join(root, "link.cs"));
    source.file = "link.cs";
    assert.throws(run, /Symlink/);
  }
});
