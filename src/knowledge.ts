export const graphFile = "gameatlas.graph.json";
export type Concept = {
  id: string;
  label: string;
  kind: string;
  detail: string;
  source: string;
  line?: number;
};
export type Relation = { from: string; to: string; label: string };
export type Knowledge = {
  version: 1;
  title: string;
  nodes: Concept[];
  edges: Relation[];
  stale?: string[];
};
export function knowledge(value: unknown): Knowledge {
  const g = value as Knowledge;
  const text = (x: unknown) => typeof x === "string" && x.trim().length > 0;
  const path = (x: string) =>
    text(x) &&
    !/[\\:\0]/.test(x) &&
    x.split("/").every((p) => p && !p.startsWith("."));
  if (
    !g ||
    g.version !== 1 ||
    !text(g.title) ||
    !Array.isArray(g.nodes) ||
    !Array.isArray(g.edges) ||
    g.nodes.length > 5000 ||
    g.edges.length > 20000 ||
    (g.stale !== undefined && (!Array.isArray(g.stale) || !g.stale.every(path)))
  )
    throw Error("Invalid or oversized GameAtlas graph");
  const ids = new Set<string>();
  for (const n of g.nodes) {
    if (
      !n ||
      ![n.id, n.kind, n.label].every(text) ||
      typeof n.detail !== "string" ||
      !path(n.source) ||
      ids.has(n.id) ||
      (n.line !== undefined && (!Number.isSafeInteger(n.line) || n.line < 1))
    )
      throw Error("Invalid or duplicate concept");
    ids.add(n.id);
  }
  for (const e of g.edges)
    if (!e || !ids.has(e.from) || !ids.has(e.to) || !text(e.label))
      throw Error("Invalid relation or missing endpoint");
  return g;
}
export function trace(g: Knowledge, id: string, reverse: boolean) {
  const links = new Map<string, string[]>();
  for (const e of g.edges) {
    const [a, b] = reverse ? [e.to, e.from] : [e.from, e.to];
    if (!links.has(a)) links.set(a, []);
    links.get(a)!.push(b);
  }
  const depth = new Map([[id, 0]]);
  for (const [key, d] of depth)
    for (const next of links.get(key) ?? [])
      if (!depth.has(next)) depth.set(next, d + 1);
  return depth;
}
