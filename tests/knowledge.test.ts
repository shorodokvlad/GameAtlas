import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { knowledge, trace, graphFile } from "../src/knowledge.ts";
const graph = {
  version: 1,
  title: "Movement",
  nodes: ["wind", "sail", "speed"].map((id) => ({
    id,
    label: id,
    kind: "Mechanic",
    detail: "",
    source: "physics.lua",
  })),
  edges: [
    { from: "wind", to: "sail", label: "fills" },
    { from: "sail", to: "speed", label: "increases" },
    { from: "speed", to: "wind", label: "changes" },
  ],
};
test("custom vocabulary, cyclic traversal and bad evidence", () => {
  const g = knowledge(graph);
  assert.equal(trace(g, "wind", false).get("speed"), 2);
  assert.equal(trace(g, "wind", true).get("speed"), 1);
  assert.throws(() => knowledge({ ...graph, nodes: graph.nodes.slice(1) }));
  assert.throws(() =>
    knowledge({ ...graph, nodes: [...graph.nodes, graph.nodes[0]] }),
  );
  assert.throws(() =>
    knowledge({
      ...graph,
      nodes: [{ ...graph.nodes[0], source: "../x" }],
      edges: [],
    }),
  );
});
test("init preserves agent files, tracks source changes and refuses unsafe graphs", () => {
  const cwd = mkdtempSync(join(tmpdir(), "atlas-"));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [resolve("scripts/gameatlas.ts"), ...args], {
      cwd,
      encoding: "utf8",
    });
  const write = (file: string, text: string) =>
    writeFileSync(join(cwd, file), text);
  const read = (file: string) => readFileSync(join(cwd, file), "utf8");
  assert.equal(run("init", "--no-discovery").status, 0);
  const skill = ".agents/skills/gameatlas/SKILL.md";
  write(skill, "custom");
  write("physics.lua", "old");
  write(".gameatlas/model.json", JSON.stringify(graph));
  assert.equal(run("init", "--no-discovery").status, 0);
  assert.equal(read(skill), "custom");
  assert.match(read(".claude/skills/gameatlas/SKILL.md"), /gameatlas/);
  assert.equal(run("sync").status, 0);
  const saved = read(graphFile);
  assert.equal(knowledge(JSON.parse(saved)).nodes.length, 3);
  write("physics.lua", "new");
  assert.match(run("status").stdout, /physics.lua/);
  symlinkSync(join(cwd, "physics.lua"), join(cwd, "linked"));
  write(
    ".gameatlas/model.json",
    JSON.stringify({
      ...graph,
      nodes: graph.nodes.map((n) => ({ ...n, source: "linked" })),
    }),
  );
  assert.notEqual(run("sync").status, 0);
  assert.equal(read(graphFile), saved);
});
test(
  "init requests a read-only map, rejects invalid evidence and preserves successful discoveries",
  { skip: process.platform === "win32" },
  () => {
    const cwd = mkdtempSync(join(tmpdir(), "discover-"));
    const fake = join(cwd, "codex");
    writeFileSync(
      fake,
      `#!/usr/bin/env node
const args=process.argv.slice(2);
if(args[0]!=="exec"||args[args.indexOf("--sandbox")+1]!=="read-only"||!args.includes("--output-schema"))process.exit(1);
console.log(process.env.RESPONSE);
`,
      { mode: 0o755 },
    );
    writeFileSync(join(cwd, "physics.lua"), "wind = 10");
    const init = (line: number) =>
      spawnSync(process.execPath, [resolve("scripts/gameatlas.ts"), "init"], {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: cwd + ":" + process.env.PATH,
          RESPONSE: JSON.stringify({
            ...graph,
            nodes: graph.nodes.map((n) => ({ ...n, line })),
          }),
        },
      });
    assert.notEqual(init(99).status, 0);
    const ok = init(1);
    assert.equal(ok.status, 0, ok.stderr);
    const file = join(cwd, graphFile);
    const saved = readFileSync(file, "utf8");
    assert.equal(knowledge(JSON.parse(saved)).edges.length, 3);
    assert.match(init(99).stdout, /Preserving/);
    assert.equal(readFileSync(file, "utf8"), saved);
  },
);
