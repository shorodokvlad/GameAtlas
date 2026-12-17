import { catalog } from "./content.ts";
import type { Index } from "./indexer.ts";
import { inventory, scenesIn } from "./world.ts";
export function analyze(index: Index) {
  const { assets, cache } = index;
  const entries = catalog(assets);
  const all = [...assets.values()];
  const scenes = scenesIn(assets).map(({ scene }) => ({
    scene,
    members: new Set(inventory(scene, assets).map(({ asset }) => asset.path)),
  }));
  const actors = all.filter(
    (a) =>
      a.kind === "Prefabs" &&
      ["Characters", "Enemies"].includes(entries.get(a.path)?.group ?? ""),
  );
  const systems = all.filter(
    (a) =>
      entries.get(a.path)?.group === "Systems" &&
      /\.(cs|prefab|asset)$/i.test(a.path),
  );
  const upgrades = all.filter(
    (a) =>
      ["Upgrades", "Abilities"].includes(entries.get(a.path)?.group ?? "") &&
      /\.(prefab|asset)$/i.test(a.path),
  );
  const ids = new Set(upgrades.map((a) => a.path));
  const parents = new Map(
    upgrades.map((a) => [a.path, (a.requires ?? []).filter((p) => ids.has(p))]),
  );
  const children = new Map(upgrades.map((a) => [a.path, [] as string[]]));
  for (const [p, refs] of parents)
    for (const ref of refs) children.get(ref)!.push(p);
  const levels = new Map<string, number>();
  const queue = upgrades
    .filter((a) => !parents.get(a.path)!.length)
    .map((a) => a.path);
  const pending = new Map([...parents].map(([p, refs]) => [p, refs.length]));
  for (const p of queue) {
    levels.set(
      p,
      parents.get(p)!.reduce((n, r) => Math.max(n, 1 + levels.get(r)!), 0),
    );
    for (const child of children.get(p)!) {
      const left = pending.get(child)! - 1;
      pending.set(child, left);
      if (!left) queue.push(child);
    }
  }
  const folders = new Set<string>();
  for (const path of cache.keys())
    if (path.endsWith(".meta")) {
      const parts = path.split("/");
      parts.pop();
      while (parts.length) {
        folders.add(parts.join("/"));
        parts.pop();
      }
    }
  const missing = new Map<string, string[]>();
  for (const [p, c] of cache)
    if (
      p.endsWith(".meta") &&
      !c.folder &&
      c.refs.length &&
      !assets.has(p.slice(0, -5)) &&
      !folders.has(p.slice(0, -5))
    ) {
      const id = c.refs[0];
      missing.set(id, [...(missing.get(id) ?? []), p.slice(0, -5)]);
    }
  const unresolved = all.flatMap((a) =>
    a.unknown.map((id) => ({ asset: a, id, missing: missing.get(id) })),
  );
  const owners = new Map<string, number>();
  for (const a of all)
    if (a.guid) owners.set(a.guid, (owners.get(a.guid) ?? 0) + 1);
  const unused = all.filter(
    (a) =>
      a.guid &&
      owners.get(a.guid) === 1 &&
      !a.usedBy.length &&
      !["Scenes", "Scripts", "Other"].includes(a.kind) &&
      !/(^|\/)(Resources|Editor|StreamingAssets|AddressableAssetsData|Plugins|Gizmos)\//i.test(
        a.path,
      ),
  );
  return {
    entries,
    actors,
    systems,
    scenes,
    upgrades,
    parents,
    levels,
    unresolved,
    unused,
    missing,
  };
}
