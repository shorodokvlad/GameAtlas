import { identify } from "./content.ts";
import { links, type Plan } from "./production.ts";
import type { Asset } from "./indexer.ts";
import type { Notes } from "./design.ts";
import type { Blueprint } from "./blueprint.ts";
export type Mark = { favorite: boolean; tags: string[]; collections: string[] };
export const blankMark: Mark = { favorite: false, tags: [], collections: [] };
export const defaults = {
  query: "",
  scope: "",
  kind: "",
  group: "",
  relation: "",
  tag: "",
  collection: "",
  favorite: false,
};
export type Filters = typeof defaults;
export type Organization = {
  marks: Record<string, Mark>;
  saved: { name: string; filters: Filters }[];
};
export const empty = (): Organization => ({ marks: {}, saved: [] });
export function parseOrganization(raw: string): Organization {
  const o = JSON.parse(raw);
  const valid = (x: unknown) => typeof x === "string" && x.length <= 200;
  const names = (x: unknown) => Array.isArray(x) && x.every(valid);
  if (
    !o ||
    !o.marks ||
    typeof o.marks !== "object" ||
    Array.isArray(o.marks) ||
    !Object.entries<Mark>(o.marks).every(
      ([id, m]) =>
        /^(guid|path):.+/.test(id) &&
        m &&
        typeof m.favorite === "boolean" &&
        names(m.tags) &&
        names(m.collections),
    ) ||
    !Array.isArray(o.saved) ||
    !o.saved.every(
      (s: Organization["saved"][number]) =>
        s &&
        valid(s.name) &&
        s.filters &&
        Object.keys(defaults).every((k) =>
          k === "favorite"
            ? typeof s.filters.favorite === "boolean"
            : valid(s.filters[k as keyof Filters]),
        ),
    )
  )
    throw Error("Invalid organization data");
  return o;
}
export function labels(text: string) {
  return [
    ...new Set(
      text
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}
export type Hit = {
  scope:
    "Assets" | "Tasks" | "Milestones" | "Design" | "Blueprints" | "Commands";
  id: string;
  title: string;
  detail: string;
  terms: string;
  asset?: Asset;
  group?: string;
};
export function records(
  assets: Map<string, Asset>,
  plan: Plan,
  notes: Notes,
  blueprint: Blueprint,
) {
  const { byPath, byId } = links(assets);
  const out: Hit[] = [];
  for (const a of assets.values()) {
    const group = identify(a, assets).group;
    out.push({
      scope: "Assets",
      id: byPath.get(a.path)!,
      title: a.path.split("/").pop()!,
      detail: a.path,
      terms: [
        a.kind,
        group,
        a.guid,
        ...(a.declarations ?? []).map((d) => d.name),
      ].join(" "),
      asset: a,
      group,
    });
  }
  for (const t of plan.tasks)
    out.push({
      scope: "Tasks",
      id: t.id,
      title: t.title,
      detail: [t.status, t.priority, t.feature].filter(Boolean).join(" / "),
      terms: [t.description, t.path, t.due, t.assignee].join(" "),
    });
  for (const m of plan.milestones)
    out.push({
      scope: "Milestones",
      id: m.id,
      title: m.name,
      detail: m.version + " / " + (m.date || "Unscheduled"),
      terms: m.released ? "released" : "planned",
    });
  for (const [id, note] of Object.entries(notes)) {
    const path = byId.get(id)?.path;
    if (id === "overview" || path)
      out.push({
        scope: "Design",
        id,
        title: path?.split("/").pop() ?? "Project overview",
        detail: note.status + " / " + (note.description || path || "Overview"),
        terms: [path, note.notes].join(" "),
      });
  }
  for (const c of blueprint.cards)
    out.push({
      scope: "Blueprints",
      id: c.id,
      title: c.title,
      detail: [c.board, c.notes].filter(Boolean).join(" / "),
      terms: c.field,
    });
  return out;
}
export function search(rows: Hit[], f: Filters, o: Organization) {
  const words = f.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = rows.filter((h) => {
    if (f.scope && f.scope !== h.scope) return false;
    const a = h.asset,
      m = a && o.marks[h.id];
    if (
      (f.favorite && !m?.favorite) ||
      (f.tag && !m?.tags.includes(f.tag)) ||
      (f.collection && !m?.collections.includes(f.collection)) ||
      (f.kind && f.kind !== a?.kind) ||
      (f.group && f.group !== h.group)
    )
      return false;
    if (
      f.relation &&
      (!a ||
        (f.relation === "Unresolved"
          ? !a.unknown.length
          : f.relation === "Referenced"
            ? !a.usedBy.length
            : a.usedBy.length))
    )
      return false;
    if (!words.length) return true;
    const haystack = [
      h.title,
      h.detail,
      h.terms,
      ...(m?.tags ?? []),
      ...(m?.collections ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  const q = f.query.trim().toLowerCase();
  const rank = (h: Hit) =>
    h.title.toLowerCase() === q
      ? 0
      : h.title.toLowerCase().startsWith(q)
        ? 1
        : 2;
  return q ? filtered.sort((a, b) => rank(a) - rank(b)) : filtered;
}
