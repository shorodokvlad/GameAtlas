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
        id.slice(0, 8) + "  " + subject.join(" "),
        index?.warnings.length ?? 0,
        date,
        hashes,
      ),
    );
  }
  return { git, log };
}

export type EditorPart = {
  type: string;
  missing: boolean;
  truncated: boolean;
  fields: { name: string; value: string; broken: boolean }[];
};
export type EditorNode = {
  name: string;
  scene: string;
  active: boolean;
  parent: number;
  id: number;
  components: EditorPart[];
};
export type EditorSnapshot = {
  version: string;
  scenes: number;
  issues: number;
  truncated: boolean;
  selected: string;
  nodes: EditorNode[];
  scriptable?: EditorPart;
};
type Update = {
  key: string;
  pulse: { id: string; response: string };
  snapshot: EditorSnapshot | null;
};
export const pollEditor = (root: string, known: string) =>
  invoke<Update>("editor_poll", { root, known });
export async function selectEditor(
  root: string,
  key: string,
  node = -1,
  path = "",
) {
  const id = await invoke<string>("editor_select", { root, key, path, node });
  for (let i = 0; i < 12; i++) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const update = await pollEditor(root, key);
    if (update.pulse.id === id) return update.pulse.response;
  }
  throw Error(
    "Unity did not confirm the selection. Check the Editor connection.",
  );
}
export async function saveGameplay(text: string) {
  if (desktop) {
    await invoke("save_design", { text, gameplay: true });
    return;
  }
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/markdown;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Gameplay.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const pollPlaytest = (root: string) =>
  invoke<unknown>("playtest", { root });
export async function savePlaytest(id: string, text: string) {
  if (desktop) {
    await invoke("save_playtest", { text });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = "playtest-" + id + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function saveWorkspace(text: string) {
  if (desktop) return invoke<boolean>("save_workspace", { text });
  downloadJSON("Workspace.gameatlas.json", text);
}
export async function saveBlueprint(text: string) {
  if (desktop) return invoke<boolean>("save_blueprint", { text });
  downloadJSON("Blueprint.gameatlas.json", text);
}
function downloadJSON(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function previousImage(
  root: string,
  id: string,
  path: string,
  max: number,
) {
  const rows = await invoke<string>("tree", { root, id });
  const row = rows
    .split("\0")
    .find((r) => r.slice(r.indexOf("\t") + 1) === path);
  const size = row && /^100\d+ blob [a-f0-9]+\s+(\d+)\t/.exec(row)?.[1];
  if (!size || +size > max)
    throw Error("Image missing at this path or over the preview limit.");
  return new Blob([
    await invoke<ArrayBuffer>("historical", { root, id, path }),
  ]);
}
