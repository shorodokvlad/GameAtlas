export type Sample = {
  scene: string;
  t: number;
  x: number;
  y: number;
  z: number;
  fps: number;
  actor: number;
  hp: number;
  coins: number;
  quests: number;
  healthKnown: boolean;
  coinsKnown: boolean;
  questsKnown: boolean;
};
export type Run = {
  id: string;
  started: string;
  active: boolean;
  samples: Sample[];
};
export function parseRun(data: unknown): Run {
  const run = data as Run;
  if (
    !run ||
    typeof run.id !== "string" ||
    !/^[a-zA-Z0-9-]{1,64}$/.test(run.id) ||
    typeof run.started !== "string" ||
    !Number.isFinite(Date.parse(run.started)) ||
    typeof run.active !== "boolean" ||
    !Array.isArray(run.samples) ||
    run.samples.length > 3600
  )
    throw Error("Invalid playtest session");
  let last = -1;
  const samples = run.samples.map((s) => {
    if (
      !s ||
      typeof s.scene !== "string" ||
      s.scene.length > 256 ||
      ![s.healthKnown, s.coinsKnown, s.questsKnown].every(
        (b) => typeof b === "boolean",
      ) ||
      ![s.actor, s.x, s.y, s.z, s.t, s.fps, s.hp, s.coins, s.quests].every(
        (n) => Number.isFinite(n) && Math.abs(n) < 1e12,
      ) ||
      s.t <= last ||
      s.t < 0 ||
      s.fps < 0
    )
      throw Error("Invalid or unordered samples");
    last = s.t;
    const {
      actor,
      scene,
      x,
      y,
      z,
      t,
      fps,
      healthKnown,
      hp,
      coinsKnown,
      coins,
      questsKnown,
      quests,
    } = s;
    return {
      actor,
      scene,
      x,
      y,
      z,
      t,
      fps,
      healthKnown,
      hp,
      coinsKnown,
      coins,
      questsKnown,
      quests,
    };
  });
  return { id: run.id, started: run.started, active: run.active, samples };
}
export function summarize(a: Sample[]) {
  let damage = 0,
    deaths = 0,
    gained = 0,
    spent = 0,
    completed = 0,
    health = false,
    wallet = false,
    quest = false,
    frames = 0;
  const events: { t: number; label: string }[] = [];
  a.forEach((s, i) => {
    const p = a[i - 1];
    frames += s.fps * (s.t - (p?.t ?? 0));
    if (!p || s.actor !== p.actor) return;
    if (s.healthKnown && p.healthKnown) {
      health = true;
      const loss = p.hp - s.hp;
      if (loss > 0) {
        damage += loss;
        events.push({ t: s.t, label: "Damage " + Number(loss.toFixed(2)) });
      }
      if (p.hp > 0 && s.hp <= 0) {
        deaths++;
        events.push({ t: s.t, label: "Death" });
      }
    }
    if (s.coinsKnown && p.coinsKnown) {
      wallet = true;
      const n = s.coins - p.coins;
      if (n)
        events.push({
          t: s.t,
          label: "Currency " + (n > 0 ? "+" : "") + Number(n.toFixed(2)),
        });
      gained += Math.max(0, n);
      spent += Math.max(0, -n);
    }
    if (s.questsKnown && p.questsKnown) {
      quest = true;
      const n = s.quests - p.quests;
      if (n > 0) {
        completed += n;
        events.push({ t: s.t, label: "Quests completed +" + n });
      }
    }
  });
  const duration = a.at(-1)?.t ?? 0;
  return {
    events,
    metrics: {
      Seconds: duration,
      "Average FPS": duration ? frames / duration : null,
      "Lowest FPS": a.length ? Math.min(...a.map((s) => s.fps)) : null,
      Damage: health ? damage : null,
      Deaths: health ? deaths : null,
      Income: wallet ? gained : null,
      Spending: wallet ? spent : null,
      "Quests completed": quest ? completed : null,
    },
  };
}
export function density(samples: Sample[], axis: "y" | "z") {
  const xs = samples.map((s) => s.x),
    ys = samples.map((s) => s[axis]);
  const left = Math.min(...xs),
    bottom = Math.min(...ys),
    width = Math.max(...xs) - left,
    height = Math.max(...ys) - bottom;
  const cells = Array<number>(32 * 16).fill(0);
  samples.forEach((s) => {
    const x = width ? Math.round((31 * (s.x - left)) / width) : 16;
    const y = height ? Math.round((15 * (s[axis] - bottom)) / height) : 8;
    cells[(15 - y) * 32 + x]++;
  });
  return { cells, left, bottom, width, height };
}
