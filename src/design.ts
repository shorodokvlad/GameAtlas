import { catalog, groups } from "./content.ts";
import type { Asset } from "./indexer.ts";
import { inventory, scenesIn } from "./world.ts";
export const stages = [
  "Unreviewed",
  "Planned",
  "In progress",
  "Implemented",
  "Verified",
] as const;
export type Note = {
  description: string;
  notes: string;
  status: (typeof stages)[number];
};
export type Notes = Record<string, Note>;
export const blank: Note = { description: "", notes: "", status: "Unreviewed" };
export function documentEntries(assets: Map<string, Asset>) {
  const data = catalog(assets);
  const counts = new Map<string, number>();
  for (const a of assets.values())
    if (a.guid) counts.set(a.guid, (counts.get(a.guid) ?? 0) + 1);
  const entries = [...data].map(([path, info]) => {
    const asset = assets.get(path)!;
    return {
      ...info,
      asset,
      title: path
        .split("/")
        .pop()!
        .replace(/\.[^.]+$/, ""),
      id:
        asset.guid && counts.get(asset.guid) === 1
          ? "guid:" + asset.guid
          : "path:" + path,
      scenes: [] as string[],
      contents: [] as string[],
    };
  });
  const byPath = new Map(entries.map((e) => [e.asset.path, e]));
  for (const { scene } of scenesIn(assets)) {
    const location = byPath.get(scene.path)!;
    for (const { asset } of inventory(scene, assets)) {
      const member = byPath.get(asset.path);
      if (member) {
        member.scenes.push(scene.path);
        location.contents.push(asset.path);
      }
    }
  }
  return entries.sort(
    (a, b) =>
      groups.indexOf(a.group) - groups.indexOf(b.group) ||
      a.title.localeCompare(b.title),
  );
}
export type Entry = ReturnType<typeof documentEntries>[number];
export function facts(e: Entry): [string, string[]][] {
  return [
    ["Scenes", e.scenes],
    ["Scene contents", e.contents],
    ["Prerequisites", e.asset.requires ?? []],
    ["References", e.asset.uses],
    ["Used by", e.asset.usedBy],
  ];
}
export function escapeText(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}\[\]()#+.!|~-])/g, "\\$1")
    .replace(/\r?\n/g, "  \n");
}
export function markdown(
  project: string,
  entries: Entry[],
  notes: Notes,
  includeNotes = false,
) {
  const lines = [
    "# " + escapeText(project) + " — Game design",
    "",
    entries.length +
      " catalog entries. Categories are inferred from project assets. Implementation status is assigned manually.",
    "",
  ];
  function prose(n: Note) {
    if (n.description) lines.push(escapeText(n.description), "");
    if (includeNotes && n.notes)
      lines.push("**Development notes**", "", escapeText(n.notes), "");
  }
  prose(notes.overview ?? blank);
  for (const group of groups) {
    const members = entries.filter((e) => e.group === group);
    if (!members.length) continue;
    lines.push("## " + group + " (" + members.length + ")", "");
    for (const e of members) {
      const note = notes[e.id] ?? blank;
      lines.push(
        "### " + escapeText(e.title),
        "",
        "**Status** " + note.status,
        "",
        "**Source** " + escapeText(e.asset.path),
        "",
      );
      prose(note);
      for (const [label, paths] of facts(e))
        if (paths.length)
          lines.push(
            "**" + label + "**",
            "",
            ...paths.map((p) => "- " + escapeText(p)),
            "",
          );
    }
  }
  return lines.join("\n");
}
