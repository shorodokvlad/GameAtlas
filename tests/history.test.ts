import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { exportHistory } from "../scripts/history.ts";
import { changes, readHistory } from "../src/history.ts";
test("read committed snapshots including nested Unity roots without touching working files", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "atlas-history-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, "Game");
  mkdirSync(join(cwd, "Assets"), { recursive: true });
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Atlas",
        "-c",
        "user.email=test@example.org",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root },
    ).toString();
  git("init", "-q");
  function file(path: string, data: string) {
    writeFileSync(join(cwd, "Assets", path), data);
  }
  const id = "a".repeat(32);
  file("Hero.prefab", "1");
  file("Hero.prefab.meta", "guid: " + id);
  file("Forest.unity", "guid: " + id);
  file("Old.cs", "old");
  git("add", "Game");
  git("commit", "-qm", "Initial");
  file("Hero.prefab", "2");
  file("Coin.png", "coin");
  unlinkSync(join(cwd, "Assets/Old.cs"));
  git("add", "Game");
  git("commit", "-qm", "Next");
  file("Pending.cs", "pending");
  const status = git("status", "--porcelain");
  const snapshots = await exportHistory(cwd);
  assert.equal(git("status", "--porcelain"), status);
  const [next, old] = readHistory(
    JSON.stringify({ format: "gameatlas-1", snapshots }),
  );
  const delta = changes(old, next);
  assert.deepEqual(delta.map((c) => c.status).sort(), [
    "Added",
    "Modified",
    "Removed",
  ]);
  assert.deepEqual(delta.find((c) => c.status === "Modified")?.locations, [
    "Assets/Forest.unity",
  ]);
  assert.throws(() => readHistory('{"format":"gameatlas-1","snapshots":[{}]}'));
});
