import type { Asset } from "./indexer.ts";
export const lanes = ["Backlog", "In progress", "Review", "Done"] as const;
export const priorities = ["High", "Medium", "Low"] as const;
export type Task = {
  id: string;
  title: string;
  description: string;
  feature: string;
  priority: (typeof priorities)[number];
  status: (typeof lanes)[number];
  due: string;
  milestone: string;
  asset: string;
  path: string;
};
export type Milestone = {
  id: string;
  name: string;
  date: string;
  version: string;
  released: boolean;
};
export type Plan = { tasks: Task[]; milestones: Milestone[] };
export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function links(assets: Map<string, Asset>) {
  const counts = new Map<string, number>();
  for (const a of assets.values())
    if (a.guid) counts.set(a.guid, (counts.get(a.guid) ?? 0) + 1);
  const byPath = new Map<string, string>(),
    byId = new Map<string, Asset>();
  for (const a of assets.values()) {
    const id =
      a.guid && counts.get(a.guid) === 1 ? "guid:" + a.guid : "path:" + a.path;
    byId.set(id, a);
    byPath.set(a.path, id);
  }
  return { byId, byPath };
}
export function progress(tasks: Task[], today = localDay()) {
  const done = tasks.filter((t) => t.status === "Done").length;
  const overdue = tasks.filter(
    (t) => t.status !== "Done" && t.due && t.due < today,
  ).length;
  return {
    done,
    overdue,
    total: tasks.length,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    ready: tasks.length > 0 && done === tasks.length,
  };
}
export function order(a: Task, b: Task) {
  return (
    priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
    (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31")
  );
}
export function reconcile(plan: Plan): Plan {
  return {
    ...plan,
    milestones: plan.milestones.map((m) =>
      m.released &&
      !progress(plan.tasks.filter((t) => t.milestone === m.id)).ready
        ? { ...m, released: false }
        : m,
    ),
  };
}
export function newTask(): Task {
  return {
    id: crypto.randomUUID(),
    title: "",
    description: "",
    feature: "",
    priority: "Medium",
    status: "Backlog",
    due: "",
    milestone: "",
    asset: "",
    path: "",
  };
}
export function samplePlan(assets: Map<string, Asset>): Plan {
  const { byPath } = links(assets);
  const after = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return localDay(d);
  };
  const milestones = [
    {
      id: "forest",
      name: "Forest playtest",
      version: "0.2.0",
      date: after(7),
      released: false,
    },
    {
      id: "keep",
      name: "Keep expansion",
      version: "0.3.0",
      date: after(24),
      released: false,
    },
  ];
  const items: [
    string,
    string,
    string,
    Task["priority"],
    Task["status"],
    number,
  ][] = [
    [
      "Tune ghost patrol range",
      "Frost Ghost",
      "Enemy AI",
      "High",
      "Backlog",
      12,
    ],
    ["Balance health pickups", "Health Potion", "Loot", "Medium", "Backlog", 5],
    [
      "Polish shield animation",
      "Ash Knight",
      "Combat",
      "High",
      "In progress",
      -1,
    ],
    [
      "Adjust slime knockback",
      "Moss Slime",
      "Combat",
      "Medium",
      "In progress",
      2,
    ],
    ["Check chest rewards", "Ember Chest", "Loot", "High", "Review", 1],
    ["Test sword hit timing", "Sunblade", "Combat", "Medium", "Review", 4],
    ["Add campfire lighting", "Campfire", "Environment", "Low", "Done", -2],
    ["Set up forest props", "Pine Tree", "Environment", "Low", "Done", -3],
  ];
  return {
    milestones,
    tasks: items.map(([title, name, feature, priority, status, days]) => {
      const path = "Assets/Prefabs/" + name + ".prefab";
      return {
        ...newTask(),
        title,
        feature,
        priority,
        status,
        due: after(days),
        milestone: days > 7 ? "keep" : "forest",
        asset: byPath.get(path) ?? "",
        path,
      };
    }),
  };
}
