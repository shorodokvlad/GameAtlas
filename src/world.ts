import type { Asset } from "./indexer.ts";
export function scenesIn(assets: Map<string, Asset>) {
  return [...assets.values()]
    .filter((a) => a.kind === "Scenes")
    .map((scene) => ({
      scene,
      targets: scene.uses.filter(
        (p) => assets.get(p)?.kind === "Scenes" && p !== scene.path,
      ),
    }));
}
// Breadth-first traversal retains the first (shortest) path and stops at other scenes.
export function inventory(scene: Asset, assets: Map<string, Asset>) {
  const found = new Map<string, { asset: Asset; via: string }>();
  const queue = [scene];
  for (const parent of queue) {
    for (const path of parent.uses) {
      const asset = assets.get(path);
      if (!asset || asset.kind === "Scenes" || found.has(path)) continue;
      found.set(path, { asset, via: parent.path });
      queue.push(asset);
    }
  }
  return [...found.values()];
}
