import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { revise } from "../scripts/incremental.ts";
import { knowledge } from "../src/knowledge.ts";
const graph = knowledge({
  title: "Orbit",
  version: 1,
  nodes: ["fuel", "ship", "moon", "music"].map((id) => ({
    id,
    source: id + ".lua",
    kind: "System",
    label: id,
    detail: "initial",
    line: 1,
  })),
  edges: [
    { from: "fuel", to: "ship", label: "powers" },
    { from: "ship", to: "moon", label: "reaches" },
  ],
});
const files = Object.fromEntries(graph.nodes.map((n) => [n.source, "hash"]));
const empty = { nodes: [], remove: [], edges: [], unlink: [] };
test("local edits preserve unrelated records, allow direct effects and reject unrelated patches", () => {
  const change = (i: number) => ({ ...graph.nodes[i], detail: "new" });
  const run = (i: number) =>
    revise(graph, ["fuel.lua"], files, () => ({
      ...empty,
      nodes: [change(i)],
    }));
  const next = run(1);
  assert.equal(next.nodes[1].detail, "new");
  assert.equal(next.nodes[3], graph.nodes[3]);
  assert.throws(() => run(2), /unrelated/);
  assert.throws(
    () =>
      revise(graph, ["fuel.lua"], files, () => ({
        ...empty,
        unlink: [graph.edges[1]],
      })),
    /Unrelated/,
  );
  assert.throws(
    () =>
      revise(graph, ["fuel.lua"], files, () => ({
        ...empty,
        remove: ["music"],
      })),
    /Invalid/,
  );
});
test(
  "watch groups edits, additions and deletions and skips unchanged sources",
  { skip: process.platform === "win32", timeout: 20000 },
  async () => {
    const cwd = mkdtempSync(join(tmpdir(), "watch-"));
    const cli = resolve("scripts/gameatlas.ts");
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
    run("init", "--no-discovery");
    const write = (name: string, text: string) =>
      writeFileSync(join(cwd, name), text);
    for (const n of graph.nodes) write(n.source, "before");
    write(".gameatlas/model.json", JSON.stringify(graph));
    run("sync");
    const patch = {
      ...empty,
      nodes: [
        { ...graph.nodes[0], detail: "after" },
        { ...graph.nodes[0], id: "engine", source: "engine.lua" },
      ],
      edges: [{ from: "engine", to: "ship", label: "moves" }],
    };
    writeFileSync(
      join(cwd, "codex"),
      `#!/usr/bin/env node
require("fs").appendFileSync("calls.log","called");
console.log(JSON.stringify(${JSON.stringify(patch)}));`,
      { mode: 0o755 },
    );
    write("engine.lua", "added");
    write("fuel.lua", "after");
    unlinkSync(join(cwd, "moon.lua"));
    const watcher = spawn(process.execPath, [cli, "watch", "--codex"], {
      cwd,
      env: { ...process.env, PATH: cwd + ":" + process.env.PATH },
    });
    try {
      const read = () =>
        knowledge(
          JSON.parse(readFileSync(join(cwd, "gameatlas.graph.json"), "utf8")),
        );
      for (let i = 0; i < 80 && read().nodes[0].detail !== "after"; i++)
        await delay(100);
      const result = read();
      assert.equal(result.nodes[0].detail, "after");
      assert.deepEqual(
        result.nodes.map((n) => n.id),
        ["fuel", "ship", "music", "engine"],
      );
      assert.deepEqual(result.edges, [graph.edges[0], patch.edges[0]]);
      assert.match(run("update"), /No source changes/);
      assert.equal(readFileSync(join(cwd, "calls.log"), "utf8"), "called");
    } finally {
      watcher.kill();
    }
  },
);
test(
  "a concurrent edit discards the patch and leaves the batch pending",
  { skip: process.platform === "win32" },
  () => {
    const cwd = mkdtempSync(join(tmpdir(), "atlas-race-"));
    const cli = resolve("scripts/gameatlas.ts");
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [cli, ...args], {
        cwd,
        encoding: "utf8",
        stdio: "pipe",
        env: { ...process.env, PATH: cwd + ":" + process.env.PATH },
      });
    const write = (file: string, data: string) =>
      writeFileSync(join(cwd, file), data);
    run("init", "--no-discovery");
    for (const node of graph.nodes) write(node.source, "initial");
    write(".gameatlas/model.json", JSON.stringify(graph));
    run("sync");
    const saved = readFileSync(join(cwd, "gameatlas.graph.json"), "utf8");
    write("ship.lua", "change");
    writeFileSync(
      join(cwd, "codex"),
      `#!/usr/bin/env node
require("fs").writeFileSync("ship.lua","changed again");
console.log(JSON.stringify(${JSON.stringify({ ...empty, remove: ["ship"] })}));`,
      { mode: 0o755 },
    );
    assert.throws(() => run("update"), /Discarding outdated patch/);
    assert.equal(
      readFileSync(join(cwd, "gameatlas.graph.json"), "utf8"),
      saved,
    );
    assert.match(run("status"), /ship.lua/);
  },
);
