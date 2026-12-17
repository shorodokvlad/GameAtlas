import type { Asset } from "./indexer.ts";
const rules = {
  Systems:
    /^(systems?|managers?|controllers?|inventory|combat|crafting|spawning|save|economy|quests?|service|shop|dialogue|spawner)$/,
  Upgrades: /^(upgrades?|perks?|talents?|enhancements?|powerups?|research)$/,
  Abilities: /^(abilities|ability|skills?|spells?|dash|jump|fireball|magic)$/,
  Weapons:
    /^(weapons?|guns?|rifles?|pistols?|swords?|bows?|blade|sunblade|axes?|daggers?|hammers?)$/,
  Items:
    /^(items?|loot|pickups?|potions?|shields?|chests?|coins?|crystals?|crowns?|armor|equipment|collectibles?)$/,
  Enemies:
    /^(enemy|enemies|monsters?|boss|bosses|slimes?|ghosts?|goblins?|zombies?|foes?)$/,
  Characters:
    /^(characters?|players?|hero|heroes|npcs?|knights?|actors?|companions?)$/,
  Locations:
    /^(locations?|maps?|levels?|zones?|biomes?|worlds?|regions?|dungeons?|areas?)$/,
};
export const groups = [
  "Characters",
  "Enemies",
  "Weapons",
  "Items",
  "Locations",
  "Abilities",
  "Upgrades",
  "Systems",
  "Unclassified",
];
function match(text: string) {
  const words = text
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z]+/);
  for (const [group, pattern] of Object.entries(rules)) {
    const word = words.find((w) => pattern.test(w));
    if (word) return { group, word };
  }
}
function stem(path: string) {
  return path
    .split("/")
    .pop()!
    .replace(/\.[^.]+$/, "");
}
export function identify(a: Asset, assets: Map<string, Asset>) {
  if (a.kind === "Scenes")
    return { group: "Locations", reason: "Unity scene file" };
  const folders = a.path.split("/").slice(1, -1).reverse();
  for (const folder of folders) {
    const hit = match(folder);
    if (hit) return { group: hit.group, reason: "Folder match in " + folder };
  }
  const hit = match(stem(a.path));
  if (hit)
    return { group: hit.group, reason: "Filename contains “" + hit.word + "”" };
  if (a.kind === "Prefabs") {
    const scripts = a.uses.filter((p) => assets.get(p)?.kind === "Scripts");
    const matches = scripts
      .map((p) => ({ p, hit: match(stem(p)) }))
      .filter((m) => m.hit);
    if (
      matches.length &&
      matches.every((m) => m.hit!.group === matches[0].hit!.group)
    )
      return {
        group: matches[0].hit!.group,
        reason: "Linked to " + matches[0].p.split("/").pop(),
      };
  }
  return { group: "Unclassified", reason: "No clear category match" };
}
export function catalog(assets: Map<string, Asset>) {
  const entries = new Map<
    string,
    { group: string; reason: string; image?: Asset }
  >();
  const paired = new Set<string>();
  for (const a of assets.values()) {
    const image =
      a.kind === "Prefabs"
        ? a.uses
            .map((p) => assets.get(p))
            .find((b) => b?.kind === "Images" && stem(b.path) === stem(a.path))
        : undefined;
    if (image) paired.add(image.path);
    entries.set(a.path, { ...identify(a, assets), image });
  }
  for (const p of paired) entries.delete(p);
  return entries;
}
