import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { parseKnowledge } from "../src/knowledge/validate.ts";
import { analyze } from "../scripts/project-analysis.ts";

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "atlas-review-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, ".gameatlas/analysis");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, "data"));
  mkdirSync(join(root, "scripts"));
  const write = (path: string, data: string) =>
    writeFileSync(join(root, path), data);
  write(".gameatlas/knowledge.json", "preserved");
  write("data/tools.json", '{"stations":{"forge":{"tier":1}}}');
  write("data/buildings.json", '{"annex":{"price":450}}');
  write("scripts/Build.cs", "\n".repeat(27) + "return forge.tier >= 2;");
  const plan = {
    version: 1,
    project: "tin-town",
    scope: "Purchase path",
    gaps: ["Other districts excluded"],
    systems: [
      { id: "craft", files: ["data/tools.json", "scripts/Build.cs"] },
      { id: "districts", files: ["data/buildings.json", "scripts/Build.cs"] },
    ],
  };
  const draft = parseKnowledge(
    readFileSync("docs/examples/workshop.json", "utf8"),
  );
  const save = () => {
    write(".gameatlas/analysis/plan.json", JSON.stringify(plan));
    write(".gameatlas/analysis/draft.json", JSON.stringify(draft));
  };
  save();
  return {
    dir,
    root,
    write,
    save,
    draft,
    plan,
    run: (...args: string[]) => analyze(root, args),
  };
}

test("resume scoped reviews, count shared sources once and persist final verification", (t) => {
  const { root, dir, run, write, draft, save } = fixture(t);
  assert.equal(run("status").next, "review craft");
  assert.ok(!existsSync(join(dir, "coverage.json")));
  assert.throws(() => run("links"), /Review system/);
  const first = run("review", "craft");
  assert.equal(first.reviewedFiles, 1);
  assert.equal(first.totalFiles, 3);
  assert.equal(run("status").next, "review districts");
  assert.equal(run("review", "districts").next, "links");
  assert.throws(() => run("finish"), /cross-system/);
  assert.equal(run("links").next, "finish");
  assert.equal(run("finish").reviewedFiles, 3);
  assert.equal(run("status").next, null);
  assert.equal(run("status").gaps.length, 1);
  draft.relationships[0].type = "permits";
  save();
  assert.equal(run("status").next, "links");
  assert.equal(run("status").reviewedSystems, 2);
  run("links");
  draft.entities[1].name = "Annex";
  save();
  assert.equal(run("status").next, "review districts");
  run("review", "districts");
  run("links");
  write("data/tools.json", '{"stations":{"forge":{"tier":2}}}');
  const stale = run("status");
  assert.deepEqual(
    stale.systems.map((s) => s.status),
    ["stale", "reviewed"],
  );
  assert.equal(stale.finished, false);
  assert.throws(() => run("finish"), /craft/);
  write("scripts/Build.cs", "short");
  assert.equal(run("status").reviewedSystems, 0);
  assert.throws(() => run("review", "craft"), /Missing line/);
  assert.equal(
    readFileSync(join(root, ".gameatlas/knowledge.json"), "utf8"),
    "preserved",
  );
});
test("reject empty reviews, invalid plans, missing sources and paths outside the project", (t) => {
  const { plan, run, save, draft } = fixture(t);
  draft.relationships = [];
  draft.entities = [];
  save();
  assert.throws(() => run("review", "craft"), /cited entities/);
  plan.systems[0].files = ["../outside"];
  save();
  assert.throws(() => run("status"));
  plan.systems[0].files = ["missing.gd"];
  save();
  assert.throws(() => run("status"), /missing.gd/);
  plan.systems = [plan.systems[1], plan.systems[1]];
  save();
  assert.throws(() => run("status"), /duplicate/);
  plan.project = "different";
  save();
  assert.throws(() => run("status"), /mismatch/);
});
