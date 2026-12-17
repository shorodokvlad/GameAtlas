import type { Finding } from "./gameplay.ts";
export const boards = [
  "Skills",
  "Quests",
  "Dialogue",
  "Crafting",
  "Progression",
] as const;
export type Board = (typeof boards)[number];
export type Card = {
  id: string;
  board: Board;
  title: string;
  notes: string;
  x: number;
  y: number;
  asset: string;
  field: string;
  value: number;
  growth: number;
  factor: number;
};
export type Wire = { from: string; to: string; label: string };
export type Blueprint = { version: 1; cards: Card[]; wires: Wire[] };
export function card(board: Board, title: string, x: number, y: number): Card {
  return {
    board,
    title,
    x,
    y,
    id: crypto.randomUUID(),
    notes: "",
    asset: "",
    field: "",
    value: 1,
    growth: 5,
    factor: 1,
  };
}
export function curve(c: Card, level: number) {
  return c.value + c.growth * (level - 1) ** c.factor;
}
export function connect(b: Blueprint, w: Wire) {
  const a = b.cards.find((c) => c.id === w.from),
    z = b.cards.find((c) => c.id === w.to);
  if (!a || !z || a.board !== z.board || a === z)
    throw Error("Choose two different nodes on one board.");
  if (
    a.board === "Crafting" &&
    (!w.label.trim() ||
      !Number.isFinite(+w.label) ||
      +w.label < 0 ||
      +w.label > 1e9)
  )
    throw Error("Invalid ingredient quantity.");
  if (b.wires.some((e) => e.from === w.from && e.to === w.to))
    throw Error("These nodes are already connected.");
  if (b.wires.length >= 400) throw Error("Limit of 400 connections reached.");
  if (a.board === "Skills") {
    const seen = new Set([w.to]);
    for (const id of seen)
      for (const edge of b.wires) if (edge.from === id) seen.add(edge.to);
    if (seen.has(w.from))
      throw Error("This prerequisite would create a cycle.");
  }
  return { ...b, wires: [...b.wires, w] };
}
export function parseBlueprint(raw: string): Blueprint {
  const b = JSON.parse(raw) as Blueprint;
  const text = (s: string, n = 200) => typeof s === "string" && s.length <= n;
  const bad = () => {
    throw Error("Invalid GameAtlas blueprint.");
  };
  if (
    !b ||
    b.version !== 1 ||
    !Array.isArray(b.cards) ||
    !Array.isArray(b.wires) ||
    b.cards.length > 150 ||
    b.wires.length > 400
  )
    bad();
  const ids = new Set<string>();
  for (const c of b.cards) {
    if (
      !c ||
      !text(c.id, 64) ||
      !/^[a-z0-9-]+$/i.test(c.id) ||
      ids.has(c.id) ||
      !boards.includes(c.board) ||
      !text(c.title) ||
      !text(c.notes, 3000) ||
      !text(c.field) ||
      !text(c.asset, 4096) ||
      ![c.x, c.y, c.value, c.growth, c.factor].every(
        (n) => Number.isFinite(n) && Math.abs(n) <= 1e9,
      ) ||
      c.factor < 0.1 ||
      c.factor > 4
    )
      bad();
    ids.add(c.id);
  }
  let out: Blueprint = { version: 1, cards: b.cards, wires: [] };
  for (const w of b.wires) {
    if (!w || !text(w.label)) bad();
    out = connect(out, w);
  }
  return out;
}
export function compareTarget(
  c: Card,
  path: string | undefined,
  results: Finding[],
) {
  if (!c.asset) return "Unlinked";
  if (!path) return "Missing asset";
  if (!c.field) return "Asset linked";
  const hits = results.filter(
    (f) => f.path === path && f.kind === "value" && f.name === c.field,
  );
  if (hits.length > 1) return "Ambiguous field";
  const h = hits[0];
  if (h?.amount == null) return "No numeric evidence";
  return (
    (h.amount === c.value ? "Matches" : "Differs") +
    " / " +
    h.amount +
    " / " +
    h.source +
    " line " +
    h.line
  );
}
export function example(paths: Map<string, string>): Blueprint {
  const cards: Card[] = [],
    wires: Wire[] = [];
  function add(
    board: Board,
    title: string,
    x: number,
    y: number,
    value: number,
    path = "",
    field = "",
    notes = "",
  ) {
    const c = {
      ...card(board, title, x, y),
      value,
      asset: paths.get("Assets/" + path) ?? "",
      field,
      notes,
    };
    cards.push(c);
    return c.id;
  }
  function wire(from: string, to: string, label = "") {
    wires.push({ from, to, label });
  }
  const jump = add(
    "Skills",
    "Double jump",
    255,
    40,
    2,
    "Gameplay/Abilities/DoubleJump.asset",
  );
  const heart = add(
    "Skills",
    "Extra heart",
    510,
    40,
    3,
    "Upgrades/ExtraHeart.asset",
  );
  const root = add("Skills", "Trail training", 0, 145, 1);
  const roll = add("Skills", "Evasive roll", 255, 250, 2);
  wire(root, jump);
  wire(jump, heart);
  wire(root, roll);
  wire(roll, add("Skills", "Shadow step", 510, 250, 5));
  const key = add(
    "Quests",
    "Find the key",
    0,
    60,
    20,
    "Quests/FindTheKey.asset",
    "coinReward",
  );
  wire(
    key,
    add(
      "Quests",
      "Enter the keep",
      280,
      60,
      50,
      "Quests/EnterTheKeep.asset",
      "coinReward",
    ),
    "Key found",
  );
  const guard = add(
    "Dialogue",
    "Gatekeeper",
    0,
    130,
    0,
    "",
    "",
    "What brings you to the keep?",
  );
  wire(
    guard,
    add("Dialogue", "Open the gate", 320, 20, 0, "", "", "You may enter."),
    "Show key",
  );
  wire(
    guard,
    add(
      "Dialogue",
      "Return to town",
      320,
      240,
      0,
      "",
      "",
      "Try the old forest road.",
    ),
    "Ask for help",
  );
  const sword = add("Crafting", "Ember sword", 340, 130, 90);
  wire(add("Crafting", "Crystal", 0, 20, 10), sword, "4");
  wire(add("Crafting", "Iron", 0, 240, 15), sword, "2");
  add("Progression", "Knight health", 0, 0, 100, "Scripts/Actor.cs", "health");
  return { version: 1, cards, wires };
}
