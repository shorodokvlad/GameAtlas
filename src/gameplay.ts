import { maskLiterals } from "./architecture.ts";
import type { Asset } from "./indexer.ts";
type Fact = {
  path: string;
  line: number;
  name: string;
  kind: "method" | "value" | "add" | "subtract";
  amount: number | null;
  method: string;
  owner: string;
};
type Source = "C# hint" | "Roslyn" | "Unity field";
export type Finding = Fact & { source: Source; category: string };
export type Step = {
  from: string;
  to: string;
  field: string;
  path: string;
  line: number;
};
const mechanics: [string, RegExp][] = [
  ["Quests", /quest|objective|mission|checkpoint/],
  ["Progression", /unlock|upgrade|levelup|experience|skill|ability|progress/],
  [
    "Combat",
    /damage|attack|shoot|health|heal|hitpoints|armor|cooldown|defense|critical/,
  ],
  [
    "Movement",
    /move|jump|speed|gravity|climb|sprint|dash|velocity|acceleration/,
  ],
  [
    "Economy",
    /gold|coins?|currency|gems?|scrap|junk|credit|money|price|cost|reward|buy|sell|craft|loot|purchase|collect|pickup|spend/,
  ],
  ["Survival", /stamina|energy|mana|hunger|oxygen|fuel|regen/],
  ["Spawning", /spawn|respawn|wave/],
];
function categorize(name: string) {
  const key = name.toLowerCase().replaceAll("_", "");
  return mechanics.find(([, pattern]) => pattern.test(key))?.[0];
}
function findings(facts: Fact[], source: Source) {
  const result: Finding[] = [];
  for (const f of facts) {
    const change = f.kind === "add" || f.kind === "subtract";
    const category =
      categorize(f.name) ?? (change ? categorize(f.method) : undefined);
    if (category) result.push({ ...f, category, source });
  }
  return result;
}
function numeric(text: string) {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[fdm]?$/i.test(text))
    return null;
  const n = Number(text.replace(/[fdm]$/i, ""));
  return Number.isFinite(n) ? n : null;
}
export function hints(path: string, source: string) {
  const facts: Fact[] = [];
  let depth = 0,
    method = "",
    body = -1;
  const owner = path.split("/").pop()!.slice(0, -3);
  for (const [index, line] of maskLiterals(source).split("\n").entries()) {
    for (const match of line.matchAll(
      /[{}]|\b(?:void|int|bool|float|double|IEnumerator|Task)\s+(\w+)\s*\(|\b(?:int|float|double|long|decimal|uint)\s+(\w+)\s*=\s*([^;{}]+);|\b(\w+)\s*([+-])=\s*([^;{}]+);/g,
    )) {
      if (match[0] === "{") {
        depth++;
        continue;
      }
      if (match[0] === "}") {
        depth--;
        if (depth < body) {
          method = "";
          body = -1;
        }
        continue;
      }
      const [, fn, field, value, target, sign, expr] = match;
      if (fn) {
        method = fn;
        body = depth + 1;
      }
      if (field && method) continue;
      const amount = numeric((value ?? expr ?? "").trim());
      if (field && amount === null) continue;
      facts.push({
        path,
        line: index + 1,
        owner,
        name: fn ?? field ?? target,
        method: fn ? "" : method,
        amount,
        kind: fn
          ? "method"
          : field
            ? "value"
            : sign === "+"
              ? "add"
              : "subtract",
      });
    }
  }
  return findings(facts, "C# hint");
}
export async function inspectGameplay(
  assets: Map<string, Asset>,
  signal?: AbortSignal,
) {
  const files = [...assets.values()].filter(
    (a) => /\.cs$/i.test(a.path) || /\.(asset|prefab)$/i.test(a.path),
  );
  const results: Finding[] = [],
    steps: Step[] = [],
    skipped: string[] = [];
  const hashes = new Map<string, string>();
  let cursor = 0;
  async function worker() {
    while (!signal?.aborted && cursor < files.length) {
      const a = files[cursor++],
        path = a.path;
      if (a.size > 2 * 1024 * 1024) {
        skipped.push(path);
        continue;
      }
      try {
        const data = await a.read();
        const text = await data.text();
        if (text.includes("\0")) {
          skipped.push(path);
          continue;
        }
        if (a.kind === "Scripts") {
          const digest = await crypto.subtle.digest(
            "SHA-256",
            await data.arrayBuffer(),
          );
          hashes.set(
            path,
            Array.from(new Uint8Array(digest), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join(""),
          );
          results.push(...hints(path, text));
          continue;
        }
        const targets = new Map(a.uses.map((p) => [assets.get(p)?.guid, p]));
        let list = "",
          indent = -1;
        for (const [i, line] of text.split("\n").entries()) {
          const field = /^(\s*)(\w+):\s*(.*?)\s*$/.exec(line);
          const item = /^(\s*)-\s+(.*)/.exec(line);
          if (field) {
            list = field[3] ? "" : field[2];
            indent = field[1].length;
          } else if (!item || item[1].length < indent) list = "";
          const key = field?.[2] ?? list;
          if (!key) continue;
          const value = field?.[3] ?? item?.[2] ?? "";
          const amount = numeric(value);
          const name = key.replace(/^(?:m_|_)/, "");
          if (amount !== null && !field?.[2].startsWith("m_"))
            results.push(
              ...findings(
                [
                  {
                    path,
                    line: i + 1,
                    name,
                    kind: "value",
                    amount,
                    owner: "",
                    method: "",
                  },
                ],
                "Unity field",
              ),
            );
          const guid = /^\{[^}]*\bguid:\s*([a-f0-9]{32})\b/i
            .exec(value)?.[1]
            ?.toLowerCase();
          const other = guid && targets.get(guid);
          if (!other) continue;
          const before =
            /^(prerequisites?|required(?:Quests?|Missions?|Upgrades?|Abilities|Ability)|requires|unlockedBy|previousQuest)$/i.test(
              name,
            );
          if (
            before ||
            /^(next(?:Quests?|Missions?|Upgrades?|Steps?)|unlocks)$/i.test(name)
          )
            steps.push({
              from: before ? other : path,
              to: before ? path : other,
              path,
              line: i + 1,
              field: key,
            });
        }
      } catch {
        skipped.push(path);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  const compare = (
    a: { path: string; line: number },
    b: { path: string; line: number },
  ) => a.path.localeCompare(b.path) || a.line - b.line;
  return {
    results: results.sort(compare),
    steps: steps.sort(compare),
    skipped: skipped.sort(),
    hashes,
  };
}
export type Scan = Awaited<ReturnType<typeof inspectGameplay>>;
export function withReport(scan: Scan, text: string) {
  const { format, hashes, facts } = JSON.parse(text);
  if (
    format !== "gameatlas-roslyn-1" ||
    !Array.isArray(facts) ||
    !hashes ||
    typeof hashes !== "object"
  )
    throw Error("Choose a GameAtlas Roslyn report.");
  if (
    !scan.hashes.size ||
    scan.hashes.size !== Object.keys(hashes).length ||
    [...scan.hashes].some(([p, h]) => hashes[p] !== h)
  )
    throw Error(
      "Scripts differ from the report. Generate a fresh report for this project.",
    );
  for (const f of facts) {
    if (
      !f ||
      !scan.hashes.has(f.path) ||
      !Number.isInteger(f.line) ||
      f.line < 1 ||
      !["method", "value", "add", "subtract"].includes(f.kind) ||
      ![f.method, f.name, f.owner].every((v) => typeof v === "string") ||
      !(f.amount === null || Number.isFinite(f.amount))
    )
      throw Error("Invalid Roslyn findings.");
  }
  return [
    ...scan.results.filter((r) => r.source === "Unity field"),
    ...findings(facts, "Roslyn"),
  ];
}
export function delta(f: Finding) {
  return f.amount === null
    ? null
    : f.kind === "subtract"
      ? -f.amount
      : f.amount;
}
export function describe(f: Finding) {
  const label = f.owner ? f.owner + "." + f.name : f.name;
  if (f.kind === "method")
    return label + "() suggests " + f.category.toLowerCase() + " behavior";
  if (f.kind === "value") return label + " starts at " + f.amount;
  const n = delta(f);
  return (
    (f.method || "Code") +
    " changes " +
    label +
    " by " +
    (n === null
      ? "a dynamic amount (" + (f.kind === "add" ? "+=" : "-=") + ")"
      : (n > 0 ? "+" : "") + n)
  );
}

export function projectBalance(
  initial: number,
  actions: Finding[],
  counts: number[],
) {
  let total = initial;
  for (const [i, action] of actions.entries()) {
    const n = counts[i] ?? 0;
    if (n === 0) continue;
    const amount = delta(action);
    if (amount === null || !Number.isSafeInteger(n) || n < 0) return null;
    total += amount * n;
  }
  return Number.isFinite(total) ? total : null;
}
