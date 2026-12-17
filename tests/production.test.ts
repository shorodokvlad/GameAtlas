import { parsePlan } from "../src/production.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  localDay,
  progress,
  newTask,
  order,
  links,
  reconcile,
} from "../src/production.ts";
import type { Asset } from "../src/indexer.ts";
test("deadlines use local calendar days and exclude completed and undated tasks", () => {
  const today = localDay(new Date(2026, 0, 2, 0, 1));
  assert.equal(today, "2026-01-02");
  const past = { ...newTask(), due: "2026-01-01" };
  assert.deepEqual(
    progress(
      [
        past,
        { ...past, status: "Done" },
        newTask(),
        { ...newTask(), due: today },
      ],
      today,
    ),
    { overdue: 1, total: 4, done: 1, percent: 25, ready: false },
  );
  assert.ok(order(past, newTask()) < 0);
  assert.ok(order({ ...newTask(), priority: "High" }, past) < 0);
});
test("reopening work invalidates a release and empty milestones cannot ship", () => {
  const m = { id: "a", name: "Demo", date: "", version: "", released: true };
  const t = { ...newTask(), milestone: m.id };
  assert.equal(
    reconcile({ tasks: [t], milestones: [m] }).milestones[0].released,
    false,
  );
  assert.equal(progress([]).ready, false);
  assert.equal(progress([{ ...t, status: "Done" }]).ready, true);
});
test("unique asset identifiers survive renames and duplicates fall back to paths", () => {
  const a = { path: "a", guid: "abc" } as Asset,
    b = { ...a, path: "b" };
  const id = links(new Map([["a", a]])).byPath.get("a")!;
  assert.equal(links(new Map([["b", b]])).byId.get(id), b);
  const duplicate = links(
    new Map([
      ["a", a],
      ["b", b],
    ]),
  );
  assert.equal(duplicate.byId.has(id), false);
  assert.equal(duplicate.byId.size, 2);
});
test("plan import checks dates, references and duplicate identifiers", () => {
  const t = { ...newTask(), title: "Build demo" };
  const plan = { tasks: [t], milestones: [] };
  assert.deepEqual(parsePlan(plan), plan);
  for (const tasks of [
    [t, t],
    [{ ...t, milestone: "missing" }],
    [{ ...t, due: "2026-02-31" }],
  ])
    assert.throws(() => parsePlan({ ...plan, tasks }));
});
