import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  existsSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import type { TestContext } from "node:test";

const cli = resolve("scripts/install-skills.ts");
function project(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "atlas skills "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(path: string, content: string) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const read = (file: string) => readFileSync(join(root, file), "utf8");
  const run = (...args: string[]) =>
    spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  return { root, write, read, run };
}
const codex = ".agents/skills/gameatlas-discover";
const claude = ".claude/skills/gameatlas-discover";
test("both providers receive portable validators and the published schema", (t) => {
  const { root, read, write, run } = project(t);
  write(".gameatlas/knowledge.json", "preserved");
  write("data/tools.json", '{"stations":{"forge":{"tier":1}}}');
  write("data/buildings.json", '{"annex":{"price":450}}');
  write("scripts/Build.cs", "\n".repeat(27) + "return forge.tier >= 2;");
  write("music/mixer.lua", "\n".repeat(81) + "return active and not muted");
  write("audio/bus.cfg", "\n".repeat(9) + "delay = 120");
  for (const dir of [codex, claude]) {
    const install = run(cli, root, dir === codex ? "codex" : "claude");
    assert.equal(install.status, 0, install.stderr);
    if (dir === codex) assert.ok(!existsSync(join(root, claude)));
    assert.equal(
      read(dir + "/SKILL.md"),
      readFileSync("skills/gameatlas-discover/SKILL.md", "utf8"),
    );
    assert.equal(
      read(dir + "/references/game-knowledge.v1.json"),
      readFileSync("schemas/game-knowledge.v1.json", "utf8"),
    );
    for (const example of ["workshop", "rhythm"]) {
      const check = run(
        dir + "/scripts/validate.mjs",
        dir + "/references/" + example + ".json",
      );
      assert.equal(check.status, 0, check.stderr);
    }
  }
  const again = run(cli, root);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(read(".gameatlas/knowledge.json"), "preserved");
  write("scripts/Build.cs", "// shortened");
  assert.notEqual(
    run(claude + "/scripts/validate.mjs", claude + "/references/workshop.json")
      .status,
    0,
  );
});
test("conflicts in either skill stop installation before writing", (t) => {
  const { root, write, read, run } = project(t);
  write(claude + "/SKILL.md", "custom");
  assert.notEqual(run(cli, root).status, 0);
  assert.equal(read(claude + "/SKILL.md"), "custom");
  assert.ok(!existsSync(join(root, ".agents")));
});
test(
  "installation refuses redirected skill directories",
  { skip: process.platform === "win32" },
  (t) => {
    const { root, run } = project(t);
    symlinkSync(root, join(root, ".agents"));
    assert.notEqual(run(cli, root).status, 0);
    assert.ok(!existsSync(join(root, "skills")));
  },
);
