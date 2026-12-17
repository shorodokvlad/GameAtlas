import { test } from "node:test";
import assert from "node:assert/strict";
import {
  curve,
  connect,
  parseBlueprint,
  example,
  compareTarget,
} from "../src/blueprint.ts";
import { hints } from "../src/gameplay.ts";
test("blueprint import rejects cyclic skills, duplicates and cross-board links", () => {
  const b = example(new Map());
  assert.deepEqual(parseBlueprint(JSON.stringify(b)), b);
  const w = b.wires[0];
  assert.throws(() => connect(b, w));
  assert.throws(
    () => connect(b, { from: w.to, to: w.from, label: "" }),
    /cycle/,
  );
  assert.throws(() => connect(b, { ...w, to: b.cards.at(-1)!.id }));
  b.cards[0].factor = 8;
  assert.throws(() => parseBlueprint(JSON.stringify(b)));
});
test("progression starts at the planned value and compares only unique field evidence", () => {
  const path = "Assets/Scripts/Actor.cs";
  const c = example(new Map([[path, "a"]])).cards.at(-1)!;
  assert.equal(curve(c, 1), 100);
  assert.equal(curve(c, 3), 110);
  const facts = hints(path, "class Actor {\n public int health = 99;\n}");
  assert.match(compareTarget(c, path, facts), /Differs/);
  assert.match(compareTarget(c, path, [...facts, ...facts]), /Ambiguous/);
  assert.equal(compareTarget(c, undefined, facts), "Missing asset");
});
