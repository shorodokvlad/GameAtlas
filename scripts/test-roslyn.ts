import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(), "atlas-symbols-"));
try {
  mkdirSync(join(dir, "Assets"));
  writeFileSync(
    join(dir, "Assets", "Wallet.cs"),
    "class Wallet {const int Reward=5; public int coins=10; public void Collect(){coins+=Reward*3;} public void Buy(int cost){coins-=cost;} void Local(){int coins=0; coins+=1;} }",
  );
  const output = execFileSync(process.execPath, ["scripts/analyze.ts", dir], {
    encoding: "utf8",
  });
  const report = output.trim().split("Import in Gameplay analysis: ").pop()!;
  const { facts } = JSON.parse(readFileSync(report, "utf8"));
  assert.deepEqual(
    facts
      .filter((f: { name: string }) => f.name === "coins")
      .map((f: { amount: number | null }) => f.amount),
    [10, 15, null],
  );
  console.log("Verified constant folding, dynamic costs and local shadowing");
  rmSync(report);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
