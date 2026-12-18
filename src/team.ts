import {
  parsePlan,
  reconcile,
  type Plan,
  type Task,
  type Milestone,
} from "./production.ts";
import { safeRelative } from "./engines.ts";
export type Comment = {
  id: string;
  asset: string;
  path: string;
  author: string;
  body: string;
  resolved: boolean;
  date: string;
};
type Event = {
  id: string;
  key: string;
  author: string;
  date: string;
  action: string;
};
export type Workspace = Plan & {
  format: "gameatlas-team-1";
  project: string;
  id: string;
  members: string[];
  comments: Comment[];
  events: Event[];
};
type Item = Task | Milestone | Comment;
const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const title = (i: Item) =>
  "title" in i ? i.title : "body" in i ? i.path : i.name;
function rows(w: Workspace) {
  const map = new Map<string, Item>();
  for (const t of w.tasks) map.set("Task/" + t.id, t);
  for (const m of w.milestones) map.set("Milestone/" + m.id, m);
  for (const c of w.comments) map.set("Comment/" + c.id, c);
  return map;
}
function event(key: string, action: string, author: string): Event {
  return { key, action, author, id: uuid(), date: now() };
}
export function createWorkspace(
  plan: Plan,
  project: string,
  author: string,
): Workspace {
  return {
    format: "gameatlas-team-1",
    id: uuid(),
    project,
    members: [author],
    comments: [],
    events: [event("Team", "Created workspace", author)],
    tasks: plan.tasks,
    milestones: plan.milestones,
  };
}
export function updateWorkspace(
  w: Workspace,
  patch: Partial<Plan & { members: string[]; comments: Comment[] }>,
  author: string,
): Workspace {
  const next = { ...w, ...patch, events: [...w.events] };
  const before = rows(w),
    after = rows(next);
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key),
      b = after.get(key);
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    let verb = !a ? "Added" : !b ? "Removed" : "Updated";
    if (a && b && "status" in a && "status" in b) {
      if (a.status !== b.status) verb = "Moved to " + b.status;
      else if (a.assignee !== b.assignee)
        verb = b.assignee ? "Assigned to " + b.assignee : "Unassigned";
    }
    if (a && b && "resolved" in b) verb = b.resolved ? "Resolved" : "Reopened";
    next.events.push(event(key, verb + " / " + title(b ?? a!), author));
  }
  for (const m of next.members)
    if (!w.members.includes(m))
      next.events.push(event("Team", "Added member / " + m, author));
  return next;
}
export function comment(
  asset: string,
  path: string,
  author: string,
  body: string,
): Comment {
  return {
    id: uuid(),
    asset,
    path,
    author,
    body: body.trim(),
    date: now(),
    resolved: false,
  };
}
export function parseWorkspace(value: unknown, project: string): Workspace {
  const w = value as Workspace;
  const bad = () => {
    throw Error("Choose a valid team workspace for " + project + ".");
  };
  const text = (x: unknown) => typeof x === "string" && x.trim().length > 0;
  if (
    !w ||
    w.format !== "gameatlas-team-1" ||
    !text(w.id) ||
    w.project !== project ||
    !Array.isArray(w.members) ||
    !w.members.length ||
    !w.members.every((m) => text(m) && m.length <= 80) ||
    new Set(w.members).size !== w.members.length ||
    !Array.isArray(w.comments) ||
    !Array.isArray(w.events)
  )
    return bad();
  const plan = parsePlan(w);
  if (
    plan.tasks.some((t) => "released" in t || "body" in t) ||
    plan.milestones.some((m) => "status" in m || "body" in m) ||
    w.comments.some(
      (c) =>
        c &&
        typeof c === "object" &&
        ("status" in c || "released" in c || "title" in c),
    )
  )
    bad();
  const members = new Set(w.members);
  if (plan.tasks.some((t) => t.assignee && !members.has(t.assignee))) bad();
  const ids = new Set<string>();
  for (const a of [...w.comments, ...w.events]) {
    if (
      !a ||
      !text(a.id) ||
      ids.has(a.id) ||
      !members.has(a.author) ||
      !text(a.date) ||
      !Number.isFinite(Date.parse(a.date))
    )
      bad();
    ids.add(a.id);
  }
  for (const c of w.comments)
    if (
      !text(c.body) ||
      !text(c.path) ||
      !safeRelative(c.path) ||
      !text(c.asset) ||
      typeof c.resolved !== "boolean"
    )
      bad();
  for (const e of w.events) if (!text(e.action) || !text(e.key)) bad();
  return {
    format: w.format,
    id: w.id,
    project: w.project,
    members: w.members,
    comments: w.comments,
    events: w.events,
    ...plan,
  };
}
export function exportWorkspace(w: Workspace) {
  const sort = <T extends { id: string }>(list: T[]) =>
    [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return (
    JSON.stringify(
      {
        ...w,
        members: [...w.members].sort(),
        tasks: sort(w.tasks),
        milestones: sort(w.milestones),
        comments: sort(w.comments),
        events: sort(w.events),
      },
      null,
      2,
    ) + "\n"
  );
}
export type Conflict = { key: string; local?: Item; incoming?: Item };
export function merge(
  local: Workspace,
  incoming: Workspace,
  choices: Map<string, boolean>,
  actor: string,
) {
  if (local.id !== incoming.id || local.project !== incoming.project)
    throw Error("This file belongs to another workspace.");
  const left = rows(local),
    right = rows(incoming);
  const events = new Map(local.events.map((e) => [e.id, e]));
  const other = new Set(incoming.events.map((e) => e.id));
  const ours = new Set(
    local.events.filter((e) => !other.has(e.id)).map((e) => e.key),
  );
  const theirs = new Set(
    incoming.events.filter((e) => !events.has(e.id)).map((e) => e.key),
  );
  for (const e of incoming.events) events.set(e.id, e);
  const conflicts: Conflict[] = [];
  let accepted = 0;
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(key),
      b = right.get(key);
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    let useIncoming = theirs.has(key);
    if (ours.has(key) === theirs.has(key)) {
      conflicts.push({ key, local: a, incoming: b });
      if (!choices.has(key)) continue;
      useIncoming = choices.get(key)!;
      const resolution = event(
        key,
        "Kept " + (useIncoming ? "incoming" : "local") + " / " + title(a ?? b!),
        actor,
      );
      events.set(resolution.id, resolution);
    }
    if (useIncoming) {
      accepted++;
      if (b) left.set(key, b);
      else left.delete(key);
    }
  }
  const items = [...left.values()];
  const milestones = items.filter((x): x is Milestone => "released" in x);
  const valid = new Set(milestones.map((m) => m.id));
  const detached: string[] = [];
  const originalTasks = items.filter((x): x is Task => "status" in x);
  const tasks = originalTasks.map((t) => {
    if (!t.milestone || valid.has(t.milestone)) return t;
    detached.push(t.title);
    return { ...t, milestone: "" };
  });
  const combined: Workspace = {
    ...local,
    tasks: originalTasks,
    milestones,
    members: [...new Set([...local.members, ...incoming.members])],
    comments: items.filter((x): x is Comment => "body" in x),
    events: [...events.values()],
  };
  const result = updateWorkspace(
    combined,
    reconcile({ tasks, milestones }),
    actor,
  );
  return { result, conflicts, accepted, detached };
}
