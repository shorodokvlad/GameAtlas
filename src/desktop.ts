import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Folder } from "./folder.ts";
import { snapshot, type Snapshot } from "./history.ts";
import { relevant, scan, type Index, type Source } from "./indexer.ts";
export const desktop = isTauri();
export const projects = () => invoke<string[]>("projects");
export const revision = () => invoke<number>("revision");
export async function nativeFolder(path?: string): Promise<Folder> {
  const root = await invoke<string | null>("select_project", {
    root: path ?? null,
  });
  if (!root) throw new DOMException("Canceled", "AbortError");
  return {
    root,
    name: root.split("/").pop()!,
    live: true,
    files: async () => {
      const rows = await invoke<Omit<Source, "read">[]>("files", { root });
      return rows.map((f) => ({
        ...f,
        read: async () =>
          new Blob([
            await invoke<ArrayBuffer>("asset", { root, path: f.path }),
          ]),
      }));
    },
  };
}
export type Saved = { local: Snapshot[]; git: Snapshot[]; log: string };
export async function restore(root: string): Promise<Saved> {
  const data = await invoke<string>("archive", { root, data: null });
  return data ? JSON.parse(data) : { local: [], git: [], log: "" };
}
export const persist = (root: string, data: Saved) =>
  invoke("archive", { root, data: JSON.stringify(data) });
export async function syncGit(root: string, old: Saved, active: () => boolean) {
  const log = await invoke<string>("commits", { root });
  if (log === old.log) return;
  const git: Snapshot[] = [];
  const previousLog = old.log.trimEnd().split("\n");
  const versions = new Map<string, number>();
  let previous: Index | undefined;
  for (const line of log.trimEnd().split("\n").filter(Boolean)) {
    if (!active()) return;
    const cached = old.git[previousLog.indexOf(line)];
    if (cached) {
      git.push(cached);
      continue;
    }
    const [id, date, ...subject] = line.split("\t");
    const hashes = new Map<string, string>();
    const files: Source[] = [];
    const tree = await invoke<string>("tree", { root, id });
    for (const row of tree.split("\0")) {
      const match = /^100\d+ blob ([a-f0-9]+)\s+(\d+)\t([\s\S]+)$/.exec(row);
      if (!match) continue;
      const [, oid, size, path] = match;
      if (!relevant(path)) continue;
      if (!versions.has(oid)) versions.set(oid, versions.size + 1);
      hashes.set(path, oid);
      files.push({
        path,
        size: Number(size),
        modified: versions.get(oid)!,
        read: async () => {
          if (!active()) throw Error("Project changed");
          return new Blob([
            await invoke<ArrayBuffer>("historical", { root, id, path }),
          ]);
        },
      });
    }
    for (const f of files)
      if (!f.path.endsWith(".meta"))
        hashes.set(
          f.path,
          hashes.get(f.path) + "/" + (hashes.get(f.path + ".meta") ?? ""),
        );
    const index: Index | undefined = files.some(
      (f) => !f.path.endsWith(".meta"),
    )
      ? await scan(files, previous)
      : undefined;
    previous = index;
    git.push(
      snapshot(
        index?.assets ?? new Map(),
        id.slice(0, 8) + " · " + subject.join(" "),
        index?.warnings.length ?? 0,
        date,
        hashes,
      ),
    );
  }
  return { git, log };
}
