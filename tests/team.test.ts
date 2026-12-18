import { test } from "node:test";
import assert from "node:assert/strict";
import { newTask } from "../src/production.ts";
import {
  createWorkspace,
  updateWorkspace,
  parseWorkspace,
  exportWorkspace,
  merge,
  comment,
} from "../src/team.ts";
const task = { ...newTask(), title: "Jump" };
const base = createWorkspace({ tasks: [task], milestones: [] }, "Game", "Ana");
test("independent assignment and comment changes merge without duplication", () => {
  const a = updateWorkspace(
    base,
    { tasks: [{ ...task, assignee: "Ana" }] },
    "Ana",
  );
  const b = updateWorkspace(
    base,
    { comments: [comment("path:Hero.gd", "Hero.gd", "Ana", "Review jump")] },
    "Ana",
  );
  const m = merge(a, b, new Map(), "Ana");
  assert.equal(m.conflicts.length, 0);
  assert.equal(m.result.tasks[0].assignee, "Ana");
  assert.equal(m.result.comments.length, 1);
  assert.equal(
    exportWorkspace(merge(m.result, b, new Map(), "Ana").result),
    exportWorkspace(m.result),
  );
  assert.throws(() => parseWorkspace(b, "Other"));
  assert.throws(() => parseWorkspace({ ...b, comments: [{}] }, "Game"));
});
test("delete versus edit needs a choice and stale imports cannot undo the decision", () => {
  const a = updateWorkspace(base, { tasks: [] }, "Ana");
  const b = updateWorkspace(
    base,
    { tasks: [{ ...task, title: "Dash" }] },
    "Ana",
  );
  const conflict = merge(a, b, new Map(), "Ana").conflicts[0];
  const resolved = merge(a, b, new Map([[conflict.key, true]]), "Ana").result;
  assert.equal(resolved.tasks[0].title, "Dash");
  assert.equal(merge(resolved, a, new Map(), "Ana").result.tasks.length, 1);
  assert.equal(
    merge(a, resolved, new Map(), "Ana").result.tasks[0].title,
    "Dash",
  );
  assert.throws(() => merge(base, { ...a, id: "other" }, new Map(), "Ana"));
});
test("a concurrent task survives milestone removal and repeated imports", () => {
  const milestone = {
    id: "release",
    name: "Launch",
    version: "1",
    date: "",
    released: false,
  };
  const start = createWorkspace(
    { tasks: [], milestones: [milestone] },
    "Game",
    "Ana",
  );
  const a = updateWorkspace(start, { milestones: [] }, "Ana");
  const b = updateWorkspace(
    start,
    { tasks: [{ ...task, milestone: milestone.id }] },
    "Ana",
  );
  const first = merge(a, b, new Map(), "Ana");
  assert.deepEqual(first.detached, ["Jump"]);
  assert.equal(first.result.tasks[0].milestone, "");
  const saved = exportWorkspace(first.result);
  const loaded = parseWorkspace(JSON.parse(saved), "Game");
  assert.equal(exportWorkspace(loaded), saved);
  assert.equal(merge(loaded, b, new Map(), "Ana").conflicts.length, 0);
});
