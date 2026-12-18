import { catalog } from "./content.ts";
import type { Asset } from "./indexer.ts";
type Script = { declared: Set<string>; words: Set<string> };
export type Scripts = { files: Map<string, Script>; skipped: string[] };
export function maskLiterals(text: string) {
  // Mask comments and literals before looking for identifiers. Never execute project code.
  return text.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"{3,}[\s\S]*?"{3,}|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
    (value) => value.replace(/[^\n]/g, " "),
  );
}
function symbols(text: string): Script {
  const code = maskLiterals(text);
  const declared = new Set(
    Array.from(
      code.matchAll(
        /\b(?:class|struct|interface|enum|record(?:\s+(?:class|struct))?)\s+([A-Za-z_]\w*)/g,
      ),
      (m) => m[1],
    ),
  );
  const words = new Set(code.match(/[A-Za-z_]\w*/g) ?? []);
  return { declared, words };
}
export async function inspectScripts(
  assets: Map<string, Asset>,
  signal?: AbortSignal,
): Promise<Scripts> {
  const scripts = [...assets.values()].filter(
    (a) => a.kind === "Scripts" && /\.cs$/i.test(a.path),
  );
  const files = new Map<string, Script>(),
    skipped: string[] = [];
  let cursor = 0;
  async function worker() {
    while (!signal?.aborted && cursor < scripts.length) {
      const a = scripts[cursor++];
      if (a.size > 2 * 1024 * 1024) {
        skipped.push(a.path);
        continue;
      }
      try {
        const text = await (await a.read()).text();
        if (text.includes("\0")) skipped.push(a.path);
        else files.set(a.path, symbols(text));
      } catch {
        skipped.push(a.path);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return { files, skipped: skipped.sort() };
}
export type Edge = { source: string; target: string; symbol?: string };
export function architecture(assets: Map<string, Asset>, scripts?: Scripts) {
  const owners = new Map<string, string | null>();
  for (const [path, s] of scripts?.files ?? [])
    for (const type of s.declared)
      owners.set(type, owners.has(type) ? null : path);
  const graph = new Map<string, Asset>();
  const edges: Edge[] = [];
  const inferred = new Map<string, Map<string, string>>();
  for (const a of assets.values()) {
    const uses = [...a.uses];
    for (const target of uses) edges.push({ source: a.path, target });
    const guesses = new Map<string, string>();
    for (const word of scripts?.files.get(a.path)?.words ?? []) {
      const target = owners.get(word);
      if (
        !target ||
        target === a.path ||
        guesses.has(target) ||
        a.uses.includes(target)
      )
        continue;
      guesses.set(target, word);
      uses.push(target);
      edges.push({ source: a.path, target, symbol: word });
    }
    if (guesses.size) inferred.set(a.path, guesses);
    graph.set(a.path, { ...a, uses, usedBy: [] });
  }
  for (const { source, target } of edges)
    graph.get(target)?.usedBy.push(source);
  return { graph, edges, inferred };
}
export type Architecture = ReturnType<typeof architecture>;
export function clusters(model: Architecture, gameplay: boolean) {
  const categories = new Map<string, string>();
  if (gameplay) {
    for (const [path, e] of catalog(model.graph)) {
      categories.set(path, e.group);
      if (e.image) categories.set(e.image.path, e.group);
    }
  }
  const groups = new Map<string, string[]>();
  for (const a of model.graph.values()) {
    const group = categories.get(a.path) ?? a.kind;
    categories.set(a.path, group);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(a.path);
  }
  const pairs = new Map<
    string,
    { source: string; target: string; count: number; guesses: number }
  >();
  for (const e of model.edges) {
    const source = categories.get(e.source)!,
      target = categories.get(e.target)!;
    if (!target) continue;
    const key = source + "/" + target;
    const pair = pairs.get(key) ?? { source, target, count: 0, guesses: 0 };
    pair.count++;
    if (e.symbol) pair.guesses++;
    pairs.set(key, pair);
  }
  return { groups, pairs: [...pairs.values()], categories };
}
export function impact(model: Architecture, root: string) {
  // One shortest reverse path per dependent. Propagate uncertainty through the entire route.
  const routes = new Map<
    string,
    { via: string; depth: number; inferred: boolean }
  >();
  const queue = [root];
  for (const via of queue) {
    const parent = routes.get(via);
    for (const path of model.graph.get(via)?.usedBy ?? []) {
      if (path === root || routes.has(path)) continue;
      routes.set(path, {
        via,
        depth: (parent?.depth ?? 0) + 1,
        inferred: !!parent?.inferred || !!model.inferred.get(path)?.has(via),
      });
      queue.push(path);
    }
  }
  return routes;
}
