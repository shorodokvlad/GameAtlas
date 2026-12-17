import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import { scan, relevant, type Source } from "../src/indexer.ts";
import { snapshot, type Snapshot } from "../src/history.ts";
export async function exportHistory(cwd: string, limit = 20) {
  function git(...args: string[]) {
    return execFileSync(
      "git",
      ["--no-pager", "--no-optional-locks", "--no-lazy-fetch", ...args],
      { cwd, maxBuffer: 128 * 1024 * 1024 },
    );
  }
  const history = git(
    "log",
    "--first-parent",
    "-n",
    String(limit),
    "--format=%H%x09%cI%x09%s",
    "HEAD",
    "--",
    "Assets",
  )
    .toString()
    .trimEnd();
  if (!history)
    throw Error("No committed Assets folder found at this project root.");
  const snapshots: Snapshot[] = [];
  const versions = new Map<string, number>();
  let previous: Awaited<ReturnType<typeof scan>> | undefined;
  for (const line of history.split("\n")) {
    const [id, date, ...subject] = line.split("\t");
    const hashes = new Map<string, string>();
    const files: Source[] = [];
    for (const row of git("ls-tree", "-rlz", id, "--", "Assets")
      .toString()
      .split("\0")) {
      const match = /^100\d+ blob ([a-f0-9]+)\s+(\d+)\t([\s\S]+)$/.exec(row);
      if (!match) continue;
      const [, oid, size, path] = match;
      if (!relevant(path)) continue;
      hashes.set(path, oid);
      if (!versions.has(oid)) versions.set(oid, versions.size + 1);
      files.push({
        path,
        size: Number(size),
        modified: versions.get(oid)!,
        read: async () => new Blob([git("cat-file", "blob", oid).toString()]),
      });
    }
    for (const f of files)
      if (!f.path.endsWith(".meta"))
        hashes.set(
          f.path,
          hashes.get(f.path) + "/" + (hashes.get(f.path + ".meta") ?? ""),
        );
    const index = files.some((f) => !f.path.endsWith(".meta"))
      ? await scan(files, previous)
      : undefined;
    previous = index;
    snapshots.push(
      snapshot(
        index?.assets ?? new Map(),
        id.slice(0, 8) + " · " + subject.join(" "),
        index?.warnings.length ?? 0,
        date,
        hashes,
      ),
    );
  }
  return snapshots;
}
if (import.meta.main) {
  if (!process.argv[2]) throw Error("Pass the path to a Unity project root.");
  const cwd = resolve(process.argv[2]);
  const snapshots = await exportHistory(cwd);
  const out = resolve(basename(cwd) + "-" + Date.now() + ".gameatlas.json");
  writeFileSync(out, JSON.stringify({ format: "gameatlas-1", snapshots }), {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Import this file in Development history", out);
}
