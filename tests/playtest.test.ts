import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRun, summarize, density } from "../src/playtest.ts";
const s = {
  actor: 1,
  t: 1,
  scene: "A",
  x: -2,
  y: 0,
  z: 0,
  fps: 60,
  hp: 10,
  coins: 20,
  quests: 0,
  healthKnown: true,
  coinsKnown: true,
  questsKnown: true,
};
test("compare consecutive samples only for the same actor and known counters", () => {
  const a = [
    s,
    { ...s, t: 3, hp: 0, coins: 15, quests: 1, fps: 30 },
    { ...s, t: 4, actor: 2 },
  ];
  assert.deepEqual(summarize(a).metrics, {
    Seconds: 4,
    "Average FPS": 45,
    "Lowest FPS": 30,
    Deaths: 1,
    Damage: 10,
    Income: 0,
    Spending: 5,
    "Quests completed": 1,
  });
  assert.equal(
    summarize([s, { ...s, t: 2, healthKnown: false }]).metrics.Deaths,
    null,
  );
  assert.equal(Math.max(...density(a, "z").cells), 3);
});
test("reject unordered and nonnumeric data, discard bridge secrets", () => {
  const r = {
    session: "secret",
    id: "a",
    started: "2026-01-01",
    active: false,
    samples: [s],
  };
  assert.ok(!("session" in parseRun(r)));
  assert.throws(() => parseRun({ ...r, samples: [s, s] }));
  assert.throws(() => parseRun({ ...r, samples: [{ ...s, x: "1" }] }));
});
