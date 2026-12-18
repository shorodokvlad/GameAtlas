import { safeRelative } from "./engines.ts";
import { identify } from "./content.ts";
import { inventory, scenesIn } from "./world.ts";
import type { Asset } from "./indexer.ts";

export type RecordFile = {
  path: string;
  stamp: string;
  category: string;
  locations: string[];
};
export type Snapshot = {
  title: string;
  date: string;
  files: RecordFile[];
  warnings: number;
};
export function snapshot(
  assets: Map<string, Asset>,
  title: string,
  warnings: number,
  date = new Date().toISOString(),
  hashes?: Map<string, string>,
): Snapshot {
  const records = new Map<string, RecordFile>();
  for (const a of assets.values())
    records.set(a.path, {
      path: a.path,
      stamp:
        hashes?.get(a.path) ??
        JSON.stringify([a.size, a.modified, a.guid, a.uses, a.unknown]),
      category: identify(a, assets).group,
      locations: [],
    });
  for (const { scene } of scenesIn(assets)) {
    records.get(scene.path)!.locations.push(scene.path);
    for (const { asset } of inventory(scene, assets))
      records.get(asset.path)!.locations.push(scene.path);
  }
  return { title, date, files: [...records.values()], warnings };
}
export function changes(from: Snapshot, to: Snapshot) {
  const old = new Map(from.files.map((f) => [f.path, f]));
  const next = new Map(to.files.map((f) => [f.path, f]));
  return [...new Set([...next.keys(), ...old.keys()])].flatMap((path) => {
    const a = old.get(path),
      b = next.get(path);
    if (
      a &&
      b &&
      a.stamp === b.stamp &&
      a.category === b.category &&
      JSON.stringify(a.locations) === JSON.stringify(b.locations)
    )
      return [];
    const status = !a
      ? "Added"
      : !b
        ? "Removed"
        : a.stamp !== b.stamp
          ? "Modified"
          : "Reclassified";
    return [
      {
        path,
        status,
        category: (b ?? a)!.category,
        locations: [
          ...new Set([...(a?.locations ?? []), ...(b?.locations ?? [])]),
        ],
      },
    ];
  });
}
export function readHistory(text: string): Snapshot[] {
  const data = JSON.parse(text);
  if (
    data?.format !== "gameatlas-1" ||
    !Array.isArray(data.snapshots) ||
    !data.snapshots.length ||
    !data.snapshots.every(
      (s: Snapshot) =>
        s &&
        typeof s.title === "string" &&
        typeof s.date === "string" &&
        Number.isFinite(Date.parse(s.date)) &&
        Number.isInteger(s.warnings) &&
        Array.isArray(s.files) &&
        s.files.every(
          (f) =>
            f &&
            typeof f.path === "string" &&
            safeRelative(f.path) &&
            typeof f.stamp === "string" &&
            typeof f.category === "string" &&
            Array.isArray(f.locations) &&
            f.locations.every((l: string) => typeof l === "string"),
        ),
    )
  )
    throw Error("Choose a valid GameAtlas history export.");
  return data.snapshots;
}
