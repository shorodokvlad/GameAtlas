import {
  adapters,
  detect,
  safeRelative,
  type Engine,
  type Declaration,
} from "./engines.ts";
import { slices, type Rect } from "./media.ts";
export type Source = {
  path: string;
  size: number;
  modified: number;
  read: () => Promise<Blob>;
};
export const kinds = [
  "Images",
  "Prefabs",
  "Scenes",
  "Scripts",
  "Audio",
  "Models",
  "Materials",
  "Other",
] as const;
export type Kind = (typeof kinds)[number];
export type Asset = Source & {
  kind: Kind;
  declarations?: Declaration[];
  guid?: string;
  slices?: Rect[];
  uses: string[];
  usedBy: string[];
  unknown: string[];
  requires?: string[];
};
export type Index = {
  graph?: Source;
  engine?: Engine;
  assets: Map<string, Asset>;
  warnings: string[];
  version?: string;
  cache: Map<
    string,
    {
      declarations?: Declaration[];
      version?: string;
      stamp: string;
      refs: string[];
      prerequisites?: string[];
      folder?: boolean;
      slices?: Rect[];
    }
  >;
};

export function classify(path: string): Kind {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (/^(png|jpg|jpeg|webp|gif|bmp|avif|tga|psd|tif|tiff|exr)$/.test(ext))
    return "Images";
  if (ext === "prefab") return "Prefabs";
  if (ext === "unity") return "Scenes";
  if (ext === "cs") return "Scripts";
  if (/^(wav|mp3|ogg|aiff|flac)$/.test(ext)) return "Audio";
  if (/^(fbx|obj|blend|gltf|glb|dae)$/.test(ext)) return "Models";
  if (/^(mat|shader|shadergraph)$/.test(ext)) return "Materials";
  return "Other";
}
export function relevant(path: string) {
  return (
    path === "ProjectSettings/ProjectVersion.txt" ||
    (path.startsWith("Assets/") && !path.includes("/."))
  );
}

const serialized =
  /\.(unity|prefab|mat|asset|controller|anim|overridecontroller|spriteatlas|playable|mask|guiskin|meta)$/i;
// Only explicit serialized prerequisite fields carry progression semantics.
function prerequisites(text: string) {
  const ids = new Set<string>();
  let list = -1;
  for (const line of text.split(/\r?\n/)) {
    const field =
      /^(\s*)(?:m_|_)?(?:prerequisites?|requiredUpgrades?|requiredAbilities|requiredAbility|requires|unlockedBy):\s*(.*)$/i.exec(
        line,
      );
    const item = /^(\s*)-\s+(.*)/.exec(line);
    let value = "";
    if (field) {
      value = field[2];
      list = value ? -1 : field[1].length;
    } else if (item && list >= 0 && item[1].length >= list) value = item[2];
    else if (line.trim()) list = -1;
    const id = /^\{[^}]*\bguid:\s*([a-f0-9]{32})\b/i.exec(value)?.[1];
    if (id) ids.add(id.toLowerCase());
  }
  return [...ids];
}
export async function scan(
  sources: Source[],
  previous?: Index,
): Promise<Index> {
  const adapter = detect(sources.map((f) => f.path));
  if (adapter && adapter.name !== "Unity")
    return scanProject(
      sources
        .filter((f) => safeRelative(f.path) && adapter.includes(f.path, false))
        .sort((a, b) => a.path.localeCompare(b.path)),
      adapter,
      previous,
    );
  if (previous?.engine && previous.engine !== "Unity") previous = undefined;
  const files = sources
    .filter((f) => relevant(f.path))
    .sort((a, b) => a.path.localeCompare(b.path));
  const assets = new Map<string, Asset>();
  const owners = new Map<string, string[]>();
  const warnings: string[] = [];
  const cache: Index["cache"] = new Map();
  let version: string | undefined;
  for (const f of files) {
    if (f.path.startsWith("Assets/") && !f.path.endsWith(".meta")) {
      assets.set(f.path, {
        ...f,
        kind: classify(f.path),
        uses: [],
        usedBy: [],
        unknown: [],
      });
    }
  }
  if (!assets.size && !files.some((f) => f.path.startsWith("ProjectSettings/")))
    throw Error(
      "Choose a Unity project root containing Assets and ProjectSettings.",
    );
  // Bound parallel reads. Binary image/audio/model data is only opened for previews.
  let cursor = 0;
  async function worker() {
    while (cursor < files.length) {
      const f = files[cursor++];
      const settings = f.path === "ProjectSettings/ProjectVersion.txt";
      if (!settings && !serialized.test(f.path)) continue;
      if (f.size > 8 * 1024 * 1024) {
        warnings.push("Over 8 MiB, skipped references in " + f.path);
        continue;
      }
      const stamp = f.size + ":" + f.modified;
      const old = previous?.cache.get(f.path);
      if (!settings && old?.stamp === stamp) {
        cache.set(f.path, old);
        continue;
      }
      try {
        const text = await (await f.read()).text();
        if (settings) {
          version = /m_EditorVersion:\s*(\S+)/.exec(text)?.[1];
          continue;
        }
        if (text.includes("\0")) {
          warnings.push("Binary serialization in " + f.path);
          continue;
        }
        const meta = f.path.endsWith(".meta");
        const pattern = meta
          ? /^guid:\s*([\da-f]{32})\b/gim
          : /\bguid:\s*([\da-f]{32})\b/gi;
        const refs = [
          ...new Set(
            Array.from(text.matchAll(pattern), (m) => m[1].toLowerCase()),
          ),
        ];
        cache.set(f.path, {
          stamp,
          refs,
          slices:
            meta && text.includes("spriteMode:") ? slices(text) : undefined,
          folder: meta && /^folderAsset:\s*yes/im.test(text),
          prerequisites:
            !meta && /\.(asset|prefab)$/i.test(f.path)
              ? prerequisites(text)
              : undefined,
        });
      } catch {
        warnings.push("Could not read " + f.path);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  for (const a of assets.values()) {
    const meta = cache.get(a.path + ".meta");
    if (meta?.slices?.length) a.slices = meta.slices;
    const id = meta?.refs[0];
    if (!id) {
      warnings.push("No GUID for " + a.path);
      continue;
    }
    a.guid = id;
    const list = owners.get(id) ?? [];
    list.push(a.path);
    owners.set(id, list);
  }
  for (const [id, paths] of owners)
    if (paths.length > 1)
      warnings.push("Duplicate GUID " + id + " in " + paths.join(", "));
  for (const a of assets.values()) {
    for (const id of cache.get(a.path)?.refs ?? []) {
      if (/^0{16}[ef0]0{15}$/.test(id)) continue;
      const paths = owners.get(id);
      if (paths?.length !== 1) {
        a.unknown.push(id);
        continue;
      }
      const target = paths[0];
      if (cache.get(a.path)?.prerequisites?.includes(id))
        (a.requires ??= []).push(target);
      if (target === a.path) continue;
      a.uses.push(target);
      assets.get(target)!.usedBy.push(a.path);
    }
  }
  return { engine: "Unity", assets, warnings: warnings.sort(), version, cache };
}

async function scanProject(
  files: Source[],
  adapter: (typeof adapters)[number],
  previous?: Index,
): Promise<Index> {
  const assets = new Map<string, Asset>(),
    cache: Index["cache"] = new Map(),
    warnings: string[] = [];
  let version: string | undefined,
    cursor = 0;
  for (const f of files) {
    if (!adapter.marker(f.path))
      assets.set(f.path, {
        ...f,
        kind: adapter.kind(f.path) ?? classify(f.path),
        uses: [],
        usedBy: [],
        unknown: [],
      });
  }
  async function worker() {
    while (cursor < files.length) {
      const f = files[cursor++];
      if (!adapter.text.test(f.path)) continue;
      if (f.size > 8 * 1024 * 1024) {
        warnings.push("Over 8 MiB, skipped " + f.path);
        continue;
      }
      const stamp = f.size + ":" + f.modified;
      const old =
        previous?.engine === adapter.name
          ? previous.cache.get(f.path)
          : undefined;
      try {
        const evidence =
          old?.stamp === stamp
            ? old
            : adapter.inspect(f.path, await (await f.read()).text());
        cache.set(f.path, { ...evidence, stamp });
        if (evidence.version) version = evidence.version;
      } catch {
        warnings.push("Could not parse " + f.path);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  for (const a of assets.values()) {
    const info = cache.get(a.path);
    if (info?.declarations) a.declarations = info.declarations;
    for (const target of info?.refs ?? []) {
      if (target === a.path) continue;
      const other = assets.get(target);
      if (!other) a.unknown.push(target);
      else {
        a.uses.push(target);
        other.usedBy.push(a.path);
      }
    }
  }
  return {
    assets,
    cache,
    version,
    engine: adapter.name,
    warnings: warnings.sort(),
  };
}
