import { useRef, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  HeartPulse,
  Boxes,
  CodeXml,
  ListChecks,
} from "lucide-react";
import type { Folder } from "./folder.ts";
import type { Index } from "./indexer.ts";
import { readPlan } from "./Production.tsx";
import { sample, type Session } from "./Timeline.tsx";
import { localDay } from "./production.ts";
import { snapshot, type Snapshot } from "./history.ts";
import {
  activity,
  layout,
  overview,
  widgets,
  type Widget,
} from "./overview.ts";
import { demo } from "./demo.ts";
import { size } from "./media.ts";
import "./overview.css";
export type Summary = {
  engine: string;
  assets: number;
  scripts: number;
  date: string;
};
export type Project = {
  name: string;
  root?: string;
  folder?: Folder;
  id?: number;
  summary?: Summary;
};
export function remember(folder: Folder, index: Index) {
  const summary = {
    engine: index.engine ?? "Unity",
    assets: index.assets.size,
    scripts: [...index.assets.values()].filter((a) => a.kind === "Scripts")
      .length,
    date: new Date().toISOString(),
  };
  if (folder.root)
    try {
      localStorage.setItem(
        "atlas.summary.v1:" + folder.root,
        JSON.stringify(summary),
      );
    } catch {}
  return summary;
}
function cached(root?: string): Summary | undefined {
  if (root)
    try {
      const s = JSON.parse(
        localStorage.getItem("atlas.summary.v1:" + root) ?? "null",
      );
      if (
        s &&
        typeof s.engine === "string" &&
        Number.isInteger(s.assets) &&
        Number.isInteger(s.scripts) &&
        typeof s.date === "string"
      )
        return s;
    } catch {}
}
const key = "atlas.overview.v1";
function saved() {
  try {
    return layout(localStorage.getItem(key));
  } catch {
    return [...widgets];
  }
}
function Activity({
  history,
  open,
  go,
  index,
}: {
  history: Snapshot[];
  index: Index;
  open: (path: string) => void;
  go: (v: string) => void;
}) {
  const series = useMemo(() => activity(history), [history]);
  const [selection, S] = useState<number>();
  const current = series[selection ?? -1] ?? series.at(-1);
  const max = Math.max(1, ...series.map((x) => x.files.length));
  if (!current)
    return (
      <p>
        Capture a baseline in{" "}
        <button onClick={() => go("Development history")}>
          Development history
        </button>{" "}
        to compare it with your working files.
      </p>
    );
  return (
    <>
      <div className="ovChart">
        {series.map((x, i) => (
          <button
            key={i}
            aria-pressed={x === current}
            onClick={() => S(i)}
            aria-label={x.to.title + ", " + x.files.length + " changes"}
            title={x.to.title}
          >
            <span>{x.files.length}</span>
            <i style={{ height: Math.max(3, (62 * x.files.length) / max) }} />
            <small>
              {x.to.title === "Working files" ? "Now" : x.to.date.slice(5, 10)}
            </small>
          </button>
        ))}
      </div>
      <p>
        {current.from.title} → {current.to.title}
      </p>
      {current.files.length === 0 && <small>No indexed changes</small>}
      {current.files.slice(0, 4).map((f) => (
        <button
          className="ovLine"
          key={f.path}
          disabled={!index.assets.has(f.path)}
          onClick={() => open(f.path)}
          title={f.path}
        >
          {f.path.split("/").pop()}
          <small>{f.status}</small>
        </button>
      ))}
      <button className="ovLink" onClick={() => go("Development history")}>
        View history <ArrowUpRight />
      </button>
    </>
  );
}
export function Overview({
  index,
  folder,
  session,
  git,
  go,
  open,
  filter,
  projects,
  switchTo,
  add,
}: {
  index: Index;
  folder: Folder;
  session: Session;
  git: Snapshot[];
  go: (v: string) => void;
  open: (p: string) => void;
  filter: (v: string) => void;
  projects: Project[];
  switchTo: (p: Project) => void;
  add: () => void;
}) {
  const [order, O] = useState<Widget[]>(saved),
    [custom, C] = useState(false),
    [error, E] = useState(""),
    [day, D] = useState(localDay()),
    [source, T] = useState("");
  useEffect(() => {
    const timer = setInterval(() => D(localDay()), 30000);
    return () => clearInterval(timer);
  }, []);
  const plan = useMemo(() => {
    try {
      return readPlan(folder, index.assets);
    } catch {
      return undefined;
    }
  }, [folder, index, day]);
  const r = useMemo(() => overview(index, plan, day), [index, plan, day]);
  const sources = useMemo(() => {
    const sets: { name: string; history: Snapshot[] }[] = [];
    if (folder === demo)
      sets.push({ name: "Sample history", history: sample(index) });
    if (session.external)
      sets.push({ name: "Imported", history: session.external });
    if (git.length > 1) sets.push({ name: "Git", history: git });
    if (session.local.length || !sets.length)
      sets.push({
        name: "Snapshots",
        history: session.local.length
          ? [
              snapshot(index.assets, "Working files", index.warnings.length),
              ...session.local,
            ]
          : [],
      });
    return sets;
  }, [folder, index, session, git]);
  const active = sources.find((s) => s.name === source) ?? sources[0];
  function update(next: Widget[]) {
    O(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      E("");
    } catch {
      E("Layout could not be saved on this device.");
    }
  }
  function move(i: number, by: number) {
    const copy = [...order];
    copy.splice(i + by, 0, ...copy.splice(i, 1));
    update(copy);
  }
  const explanation = useRef<HTMLDetailsElement>(null);
  const issueCount =
    r.unresolved.length +
    r.late.length +
    r.missed.length +
    index.warnings.length;
  const attention = [
    ...r.unresolved.slice(0, 6).map((a) => ({
      title: a.path,
      tag: a.unknown.length + " unresolved",
      click: () => open(a.path),
    })),
    ...r.late.slice(0, 6).map((t) => ({
      title: t.title,
      tag: "Overdue / " + t.due,
      click: () => go("Production"),
    })),
    ...r.missed.slice(0, 6).map((m) => ({
      title: m.name,
      tag: "Release late",
      click: () => go("Production"),
    })),
    ...index.warnings.slice(0, 6).map((title) => ({
      title,
      tag: "Scan warning",
      click: () => filter("All assets"),
    })),
  ];
  return (
    <div className="ov">
      <div className="ovHead">
        <h2>{folder.name}</h2>
        <small>
          {index.engine} {index.version}
        </small>
        <button aria-expanded={custom} onClick={() => C(!custom)}>
          <SlidersHorizontal />
          Customize
        </button>
      </div>
      {custom && (
        <section className="ovSettings">
          {widgets.map((w) => (
            <label key={w}>
              <input
                type="checkbox"
                checked={order.includes(w)}
                onChange={() =>
                  update(
                    order.includes(w)
                      ? order.filter((x) => x !== w)
                      : [...order, w],
                  )
                }
              />
              {w}
            </label>
          ))}
          <button onClick={() => update([...widgets])}>Restore defaults</button>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {!plan && (
        <p role="alert">
          Production data unavailable. Check the saved plan in Production.
        </p>
      )}
      <div className="ovStats">
        <button
          onClick={() => {
            if (explanation.current) {
              explanation.current.open = !explanation.current.open;
            }
          }}
        >
          <HeartPulse />
          Health score<b>{r.score ?? "N/A"}</b>
          <small>
            {r.score === null ? "Insufficient coverage" : "Out of 100"}
          </small>
        </button>
        <button onClick={() => go("Production")}>
          <ListChecks />
          Task progress<b>{r.stats.total ? r.stats.percent + "%" : "N/A"}</b>
          <small>
            {r.stats.done} of {r.stats.total} complete
          </small>
        </button>
        <button onClick={() => filter("All assets")}>
          <Boxes />
          Assets<b>{r.assets.toLocaleString()}</b>
          <small>{size(r.bytes)} on disk</small>
        </button>
        <button onClick={() => filter("Scripts")}>
          <CodeXml />
          Scripts<b>{r.scripts.toLocaleString()}</b>
          <small>{size(r.codeBytes)} of code</small>
        </button>
      </div>
      <details ref={explanation}>
        <summary>How health is scored</summary>
        <p>
          Start at 100. Deduct 5 per unresolved link (up to 40), 2 per scan
          warning (20), 5 per overdue task (25) and 5 per late unreleased
          milestone (15). Current deductions in that order are{" "}
          {r.deductions.join(", ")}. This measures indexed issues and scheduling
          risk. Empty projects, unavailable plans and Unreal inventories have no
          score.
        </p>
      </details>
      <div className="ovGrid">
        {order.map((w, i) => (
          <section key={w} aria-label={w}>
            <div className="ovHead">
              <h3>{w}</h3>
              {custom && (
                <>
                  <button
                    aria-label={"Move " + w + " earlier"}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    aria-label={"Move " + w + " later"}
                    disabled={i === order.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </button>
                </>
              )}
              {w === "Activity" && (
                <select
                  aria-label="Activity source"
                  value={active.name}
                  onChange={(e) => T(e.target.value)}
                >
                  {sources.map((s) => (
                    <option key={s.name}>{s.name}</option>
                  ))}
                </select>
              )}
            </div>
            {w === "Activity" && (
              <Activity
                key={active.name}
                history={active.history}
                go={go}
                open={open}
                index={index}
              />
            )}
            {w === "Milestones" && (
              <>
                {!r.milestones.length && (
                  <p>Create a milestone in Production to track a release.</p>
                )}
                {r.milestones.slice(0, 5).map((m) => (
                  <button
                    className="ovMilestone"
                    key={m.id}
                    onClick={() => go("Production")}
                  >
                    <span>
                      {m.name} {m.version}
                      <b>
                        {m.released ? "Released" : m.done + " / " + m.total}
                      </b>
                    </span>
                    <progress max="100" value={m.percent} aria-label={m.name} />
                    <small>
                      {m.date || "Unscheduled"}
                      {m.overdue ? " / " + m.overdue + " overdue" : ""}
                      {m.ready && !m.released ? " / Ready" : ""}
                    </small>
                  </button>
                ))}
                <button className="ovLink" onClick={() => go("Production")}>
                  Open production <ArrowUpRight />
                </button>
              </>
            )}
            {w === "Needs attention" && (
              <>
                {!attention.length && (
                  <p>No current flags from available checks.</p>
                )}
                {attention.slice(0, 6).map((a, n) => (
                  <button key={n} className="ovLine" onClick={a.click}>
                    {a.title}
                    <small className="ovAlert">{a.tag}</small>
                  </button>
                ))}
                {issueCount > 6 && <p>{issueCount - 6} more flags</p>}
                {index.engine === "Unreal" && (
                  <p>Binary package references are unavailable.</p>
                )}
              </>
            )}
            {w === "Asset types" && (
              <>
                {!r.assets && <p>No assets indexed.</p>}
                {r.counts.map(([kind, n]) => (
                  <button
                    className="ovType"
                    key={kind}
                    onClick={() => filter(kind)}
                  >
                    {kind}
                    <progress max={r.assets} value={n} aria-label={kind} />
                    {n}
                  </button>
                ))}
              </>
            )}
            {w === "Projects" && (
              <>
                <p>
                  Last scanned totals. Select a project to reopen it.
                  {!folder.root &&
                    " This tab keeps up to six recent folders, including the demo. Export work before switching."}
                </p>
                {projects.map((p, n) => {
                  const s = p.summary ?? cached(p.root),
                    current = p.root
                      ? p.root === folder.root
                      : p.folder === folder;
                  return (
                    <button
                      className="ovLine"
                      key={n}
                      disabled={current}
                      title={p.root ?? p.name}
                      onClick={() => switchTo(p)}
                    >
                      <span>
                        {p.name}
                        {p.id &&
                        projects.filter((q) => q.name === p.name).length > 1
                          ? " #" + p.id
                          : ""}
                        {current ? " (current)" : ""}
                        <small>{p.root}</small>
                        {s && !current && (
                          <small>
                            Scanned {new Date(s.date).toLocaleString()}
                          </small>
                        )}
                      </span>
                      <small>
                        {s
                          ? s.engine +
                            " / " +
                            s.assets +
                            (s.assets === 1 ? " asset / " : " assets / ") +
                            s.scripts +
                            (s.scripts === 1 ? " script" : " scripts")
                          : "Open to scan"}
                      </small>
                    </button>
                  );
                })}
                <button className="ovLink" onClick={add}>
                  Open another project <ArrowUpRight />
                </button>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
