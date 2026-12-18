import type { Index } from "./indexer.ts";
import { progress, localDay, type Plan } from "./production.ts";
import { changes, type Snapshot } from "./history.ts";
export const widgets = [
  "Milestones",
  "Activity",
  "Needs attention",
  "Asset types",
  "Projects",
] as const;
export type Widget = (typeof widgets)[number];
export function layout(raw: string | null): Widget[] {
  try {
    const list = JSON.parse(raw ?? "null");
    if (Array.isArray(list) && list.every((w) => widgets.includes(w)))
      return [...new Set<Widget>(list)];
  } catch {}
  return [...widgets];
}
export function activity(history: Snapshot[]) {
  return history
    .slice(0, 12)
    .flatMap((to, i) => {
      const from = history[i + 1];
      if (!from) return [];
      return [{ from, to, files: changes(from, to) }];
    })
    .reverse();
}
export function overview(index: Index, plan?: Plan, today = localDay()) {
  const files = [...index.assets.values()];
  const unresolved = files.filter((a) => a.unknown.length);
  const broken = unresolved.reduce((n, a) => n + a.unknown.length, 0);
  const warnings = index.warnings.length;
  const tasks = plan?.tasks ?? [];
  const stats = progress(tasks, today);
  const late = tasks
    .filter((t) => t.status !== "Done" && t.due && t.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));
  const milestones = (plan?.milestones ?? [])
    .map((m) => ({
      ...m,
      ...progress(
        tasks.filter((t) => t.milestone === m.id),
        today,
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.released) - Number(b.released) ||
        (a.date || "9999").localeCompare(b.date || "9999"),
    );
  const missed = milestones.filter(
    (m) => !m.released && m.date && m.date < today,
  );
  const deductions = [
    Math.min(40, broken * 5),
    Math.min(20, warnings * 2),
    Math.min(25, late.length * 5),
    Math.min(15, missed.length * 5),
  ];
  const score =
    files.length && plan && index.engine !== "Unreal"
      ? 100 - deductions.reduce((a, b) => a + b, 0)
      : null;
  const scripts = files.filter((a) => a.kind === "Scripts");
  const counts = new Map<string, number>();
  for (const f of files) counts.set(f.kind, (counts.get(f.kind) ?? 0) + 1);
  return {
    score,
    deductions,
    unresolved,
    broken,
    warnings,
    late,
    missed,
    stats,
    milestones,
    counts: [...counts].sort((a, b) => b[1] - a[1]),
    bytes: files.reduce((n, a) => n + a.size, 0),
    scripts: scripts.length,
    codeBytes: scripts.reduce((n, a) => n + a.size, 0),
    assets: files.length,
  };
}
