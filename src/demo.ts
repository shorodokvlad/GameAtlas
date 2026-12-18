import exampleGraph from "../docs/design-map.json";
import type { Folder } from "./folder.ts";
import type { Source } from "./indexer.ts";

// Original 16-pixel art for the in-memory example. Each image gets real PNG bytes.
const patterns: Record<string, string[]> = {
  "Ash Knight": [
    "......rrrrr",
    ".....rRrr..r",
    "....rr.....rr",
    "....rr......r",
    "...ssSSSSs",
    "..sWWSSSSSs",
    "..sSSssSSSSs",
    "..shhhhhhhhs",
    "..shhbbbbhhs",
    "...sshhhhss",
    "..rRRrrrrrrr",
    ".rrssSSssSssr",
    "rrsSssggsssSr",
    "r..shsssshss",
    "...ss....ss",
    "..sss....sss",
  ],
  "Moss Slime": [
    "",
    "",
    "",
    "",
    "",
    "",
    ".....ggg",
    "...ggGGGGgg",
    "..gGWWGGGGGg",
    ".gGWGGGGGGGGg",
    ".gGGGhhGGGhhGg",
    "gGGGGhhGGGhhGGg",
    "gGggGGGGGGGGGgg",
    "gggGGggggGGgggg",
    ".ggggggggggggg",
  ],
  Sunblade: [
    ".............WW",
    "............WSW",
    "...........WSWs",
    "..........WSWss",
    ".........WSWss",
    "........WSWss",
    "....y..WSWss",
    "...yYyWSWss",
    "....yYYsss",
    ".....yYys",
    "....rsyYYy",
    "...rr..yYy",
    "..rr....y",
    ".yYy",
    ".yy",
  ],
  "Health Potion": [
    "......ooo",
    "......Ooo",
    ".....sWWWs",
    "......Wws",
    "......Wws",
    ".....sWwws",
    "....sWwwwWs",
    "...sWWwwwwws",
    "..sWwRrRRRrws",
    "..sWWRRRRRRrs",
    "..sWRRRRRRRrs",
    "..swRRRRRRrrs",
    "...srrrrrrrs",
    "....sssssss",
  ],
  "Ember Chest": [
    "",
    "",
    "",
    "...yyyyyyyyy",
    "..yYOOOOOOOyY",
    ".yYOyOOOOOyOYy",
    ".yOoYoooooYOoy",
    ".yyyyyyyyyyyyy",
    ".hhhhhyYYhhhhh",
    ".yOOooYhyooOOy",
    ".yOoyoyyyoyOoy",
    ".yooyoooooyooy",
    ".yyyyyyyyyyyyy",
    ".oo........oo",
  ],
  "Void Crystal": [
    ".......P",
    "......PWP",
    ".....PPWWP",
    "....PpPWWPP",
    "...PppPWPPPp",
    "..PpppPPPPPpp",
    "..ppppPPPPppp",
    "..ppppPPPpppp",
    "..ppppPPppppp",
    "...pppPppppp",
    "....ppPpppp",
    ".....pPppp",
    "......Ppp",
    ".......p",
  ],
  Wildcap: [
    "",
    "",
    "....rrrrrr",
    "...rWRRRWWr",
    "..rWWRRRWWRr",
    ".rRRRRRRRRRRr",
    "rRRRWWRRRRWWRr",
    "rRRRWWRRRRRWRr",
    "rrrrrrrrrrrrrr",
    ".oooooOOooooo",
    ".....yYYy",
    ".....yYYy",
    "....yYYYyy",
    "....yyyyyy",
  ],
  "Gold Crown": [
    "",
    "",
    "",
    "",
    "......Y",
    "..Y..YYY..Y",
    "..Yy.YYY.yY",
    "..YYyYYYyYY",
    "..oYYYYYYYo",
    "..oYyYRYyYo",
    "..oYYYrYYYo",
    "..oyyyyyyyo",
    "..YYYYYYYYY",
  ],
  "Frost Ghost": [
    "",
    "",
    ".....bbbb",
    "....bWWWWb",
    "...bWWWWWWb",
    "..bWWWWWWWWb",
    "..bWWhhWWhhb",
    "..bWWhhWWhhb",
    ".bbWWWWWWWWb",
    "bbWWWWWhWWWWb",
    "bbWWWWWWWWWWb",
    ".bWWWWWWWWWb",
    ".bbWWbbWWbbb",
    ".b.bb..bb..b",
  ],
  "Oak Shield": [
    "",
    "......yy",
    "...yyyYYyyy",
    ".yyYYYYYYYYyy",
    ".yYoooyyoooYy",
    ".yOoooYYoooOy",
    ".yOoyyYYyyoOy",
    ".yOoyYYYYyoOy",
    ".yOoooYYoooOy",
    "..yOooYYooOy",
    "..yyooYYooyy",
    "...yyooooyy",
    "....yyOOyy",
    "......yy",
  ],
  Campfire: [
    "",
    ".......y",
    ".......yy",
    "......yYy",
    "...y..yYYy",
    "...yyYYWYYy",
    "..yyYYWWYYy.y",
    "..yYYWWWYYyyy",
    "..yYYWWWYYYyy",
    "...oyYYYyyyo",
    "....ooyyyoo",
    "..OOoooooooOO",
    "..ooOOoooOOoo",
    "....ooOOOoo",
  ],
  "Pine Tree": [
    ".......G",
    "......gGG",
    ".....ggGGG",
    "....ggGGGGG",
    "...ggggggggg",
    ".....ggGGG",
    "....gggGGGG",
    "...ggggGGGGG",
    "..ggggggggggg",
    "....ggggGGG",
    "...gggggGGGG",
    "..ggggggGGGGG",
    ".ggggggggggggg",
    "......oOo",
    "......oOo",
  ],
};
const colors: Record<string, string> = {
  s: "#7384ad",
  S: "#bccbe9",
  W: "#f2faff",
  w: "#7ccddc",
  h: "#1d1b3d",
  r: "#bd3854",
  R: "#ff6865",
  y: "#f5a733",
  Y: "#ffe67d",
  g: "#239872",
  G: "#71ed9a",
  o: "#944632",
  O: "#e87f3c",
  P: "#c8a4ff",
  p: "#8654db",
  b: "#58d5fd",
};
async function pixel(rows: string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  for (const outline of [true, false])
    rows.forEach((row, y) =>
      Array.from(row).forEach((value, x) => {
        if (value === ".") return;
        c.fillStyle = outline ? "#100f27" : colors[value];
        const edge = outline ? 2 : 0;
        c.fillRect(
          2 + x * 4 - edge,
          2 + y * 4 - edge,
          4 + edge * 2,
          4 + edge * 2,
        );
      }),
    );
  return new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!)));
}
export const demo: Folder = {
  name: "Emberfall",
  live: false,
  async files() {
    const files: Source[] = [];
    let id = 0;
    function add(path: string, content: Blob | string) {
      const data = typeof content === "string" ? new Blob([content]) : content;
      files.push({
        path,
        size: data.size,
        modified: 0,
        read: async () => data,
      });
    }
    function asset(path: string, data: Blob | string) {
      const guid = (++id).toString(16).padStart(32, "a");
      add("Assets/" + path, data);
      add("Assets/" + path + ".meta", "guid: " + guid);
      return "{fileID: 1, guid: " + guid + ", type: 3}";
    }
    add("gameatlas.graph.json", JSON.stringify(exampleGraph));
    add("ProjectSettings/ProjectVersion.txt", "m_EditorVersion: 6000.0");
    const jump = asset(
      "Gameplay/Abilities/DoubleJump.asset",
      "m_Name: Double Jump",
    );
    asset(
      "Upgrades/ExtraHeart.asset",
      "m_Name: Extra Heart\nprerequisite: " + jump,
    );
    const manager = asset(
      "Scripts/InventoryManager.cs",
      `public class InventoryManager {
 public int coins = 40;
 public int crystals = 5;
 public void CollectBounty() { coins += 25; }
 public void BuyPotion() { coins -= 15; }
 public void SellLoot() { coins += 10; }
 public void CraftSword() { crystals -= 4; }
 public void ClaimReward() { crystals += 2; }
}`,
    );
    const quest = asset(
      "Quests/EnterTheKeep.asset",
      "m_Name: Enter the Keep\ncoinReward: 50",
    );
    asset(
      "Quests/FindTheKey.asset",
      "m_Name: Find the Key\ncoinReward: 15\nnextQuest: " + quest,
    );
    const refs: string[] = [];
    const script = asset(
      "Scripts/Actor.cs",
      `public class Actor {
 public int health = 100;
 public float moveSpeed = 5.5f;
 public float jumpForce = 8f;
 public void TakeDamage(int damage) { health -= damage; }
 public void Heal() { health += 20; }
 public void Jump() {}
}`,
    );
    const loot = asset(
      "Scripts/Pickup.cs",
      "public class Pickup { public InventoryManager inventory; }",
    );
    const imgs = await Promise.all(
      Object.entries(patterns).map(
        async ([name, rows]) => [name, await pixel(rows)] as const,
      ),
    );
    for (const [name, img] of imgs) {
      const texture = asset("Art/Sprites/" + name + ".png", img);
      const code = /Knight|Slime|Ghost/.test(name) ? script : loot;
      refs.push(
        asset(
          "Prefabs/" + name + ".prefab",
          "%YAML 1.1\nm_Sprite: " +
            texture +
            (name === "Moss Slime"
              ? "\nmaxHealth: 30\ndamage: 6"
              : name === "Frost Ghost"
                ? "\nmaxHealth: 65\ndamage: 14"
                : name === "Ash Knight"
                  ? "\nmaxHealth: 100\ndamage: 22"
                  : "") +
            (name === "Ember Chest" ? "\nmanager: " + manager : "") +
            (/Campfire|Pine Tree/.test(name) ? "" : "\nm_Script: " + code),
        ),
      );
      if (name === "Ash Knight")
        asset("Materials/Player.mat", "m_Texture: " + texture);
    }
    add("Assets/Art/MissingBadge.png.meta", "guid: " + "b".repeat(32));
    const keep = asset(
      "Scenes/Keep.unity",
      [refs[0], ...refs.slice(7), "badge: {guid: " + "b".repeat(32) + "}"].join(
        "\n",
      ),
    );
    asset("Scenes/Forest.unity", [...refs.slice(0, 7), keep].join("\n"));
    asset("Art/Strips/Crystal.png", await crystalStrip());
    const sound = chime();
    asset("Sounds/Chime.wav", sound);
    asset("Sounds/Chime copy.wav", sound);
    return files;
  },
};

export function demoRuns() {
  return [0, 1].map((k) => ({
    id: "demo-" + k,
    started: "2026-04-0" + (3 - k) + "T14:00:00Z",
    active: false,
    samples: Array.from({ length: 180 }, (_, i) => ({
      scene: "Forest",
      actor: 1,
      t: i + 1,
      x: i / 6 + 2 * Math.sin(i / 9),
      y: 4 * Math.sin(i / 19) + Math.sin(i / 4),
      z: Math.cos(i / 11) * 6,
      fps: 59 - 3 * k + Math.sin(i / 5) - (i % 60 < 6 ? 12 + 5 * k : 0),
      healthKnown: true,
      hp: 100 - Math.floor((i % (k ? 60 : 120)) / (k ? 11 : 21)) * 20,
      coinsKnown: true,
      coins: 40 + Math.floor(i / 17) * 10 - Math.floor(i / 43) * (15 + k * 5),
      questsKnown: true,
      quests: Math.floor(i / (50 + k * 15)),
    })),
  }));
}

async function crystalStrip() {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 32;
  const c = canvas.getContext("2d")!;
  for (let i = 0; i < 6; i++) {
    const w = [9, 7, 4, 2, 4, 7][i],
      cx = i * 32 + 16;
    for (let y = -12; y <= 12; y++) {
      const r = Math.round(w * (1 - Math.abs(y) / 13));
      for (let x = -r; x <= r; x++) {
        c.fillStyle =
          Math.abs(x) === r
            ? "#542e98"
            : y < 0
              ? x < 0
                ? "#effffd"
                : "#62efd0"
              : x < 0
                ? "#27a9cd"
                : "#8171fd";
        c.fillRect(cx + x, 16 + y, 1, 1);
      }
    }
    for (const [x, y] of [
      [-11, 6],
      [10, -7],
    ]) {
      c.fillStyle = "#ffdd86";
      const n = (i + 1) % 3;
      c.fillRect(cx + x - n, 16 + y, 2 * n + 1, 1);
      c.fillRect(cx + x, 16 + y - n, 1, 2 * n + 1);
    }
  }
  return new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!)));
}
function chime() {
  const rate = 22050,
    n = rate;
  const bytes = new ArrayBuffer(44 + n * 2),
    view = new DataView(bytes);
  const label = (at: number, s: string) =>
    new Uint8Array(bytes, at, s.length).set(new TextEncoder().encode(s));
  label(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    let sample = 0;
    for (const [j, hz] of [523, 659, 784].entries()) {
      const t = i / rate - j * 0.14;
      if (t > 0)
        sample +=
          Math.sin(t * 2 * Math.PI * hz) *
          Math.exp(-8 * t) *
          Math.min(1, t * 120);
    }
    view.setInt16(44 + i * 2, sample * 7000, true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}
