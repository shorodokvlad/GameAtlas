import type { Asset } from "./indexer.ts";

// Reserve separate lanes for upstream users and downstream dependencies.
export function neighborhood(
  assets: Map<string, Asset>,
  root: Asset,
  depth: number,
  limit = 12,
) {
  const lanes = new Map<number, Asset[]>([[0, [root]]]);
  const seen = new Set([root.path]);
  let truncated = false;
  for (let hop = 1; hop <= depth; hop++) {
    for (const direction of [-1, 1]) {
      const lane: Asset[] = [];
      lanes.set(direction * hop, lane);
      outer: for (const parent of lanes.get(direction * (hop - 1))!) {
        for (const path of direction < 0 ? parent.usedBy : parent.uses) {
          const asset = assets.get(path);
          if (!asset || seen.has(path)) continue;
          if (lane.length >= limit) {
            truncated = true;
            break outer;
          }
          seen.add(path);
          lane.push(asset);
        }
      }
    }
  }
  const points = Array.from(lanes).flatMap(([level, lane]) =>
    lane.map((asset, i) => ({
      asset,
      level,
      x: level * 246,
      y: (i - (lane.length - 1) / 2) * 98,
    })),
  );
  const edges = points.flatMap(({ asset }) =>
    asset.uses
      .filter((p) => seen.has(p))
      .map((target) => ({ source: asset.path, target })),
  );
  return { points, edges, truncated };
}
