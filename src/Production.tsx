import { parseWorkspace, updateWorkspace, type Workspace } from "./team.ts";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import {
  CalendarDays,
  Plus,
  ArrowUpRight,
  Flag,
  Columns3,
  LayoutDashboard,
  Trash2,
  X,
} from "lucide-react";
import type { Asset, Index } from "./indexer.ts";
import type { Folder } from "./folder.ts";
import { demo } from "./demo.ts";
import { catalog } from "./content.ts";
import {
  lanes,
  priorities,
  newTask,
  localDay,
  order,
  progress,
  links,
  reconcile,
  samplePlan,
  parsePlan,
  type Task,
  type Plan,
  type Milestone,
} from "./production.ts";
import "./production.css";
const sessions = new WeakMap<Folder, Plan>();
const storeKey = (f: Folder) =>
  f.root || f === demo ? "atlas.production.v1:" + (f.root ?? "sample") : "";
export function readPlan(folder: Folder, assets: Map<string, Asset>) {
  const cached = sessions.get(folder);
  if (cached) return cached;
  const key = storeKey(folder);
  if (key) {
    const saved = localStorage.getItem(key);
    if (saved) {
      const raw = JSON.parse(saved);
      const plan =
        raw.format === "gameatlas-team-1"
          ? parseWorkspace(raw, folder.name)
          : parsePlan(raw);
      sessions.set(folder, plan);
      return plan;
    }
  }
  const plan =
    folder === demo
      ? samplePlan(assets)
      : ({ tasks: [], milestones: [] } as Plan);
  sessions.set(folder, plan);
  return plan;
}
const actors = new WeakMap<Folder, string>();
export function workspace(plan: Plan): Workspace | undefined {
  return "format" in plan && plan.format === "gameatlas-team-1"
    ? (plan as Workspace)
    : undefined;
}
export function member(folder: Folder, w: Workspace) {
  let name = actors.get(folder);
  try {
    name ??= storeKey(folder)
      ? (localStorage.getItem(storeKey(folder) + ":member") ?? undefined)
      : undefined;
  } catch {}
  return name && w.members.includes(name) ? name : w.members[0];
}
export function writePlan(folder: Folder, plan: Plan, actor?: string) {
  const key = storeKey(folder);
  if (key) localStorage.setItem(key, JSON.stringify(plan));
  sessions.set(folder, plan);
  if (actor) {
    actors.set(folder, actor);
    if (key)
      try {
        localStorage.setItem(key + ":member", actor);
      } catch {}
  }
}
const dateLabel = (date: string) =>
  date
    ? new Date(date + "T12:00:00").toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No date";
type Editor = Task | Milestone;
export function Production({
  index,
  folder,
  Preview,
  open,
  initial,
  focus,
}: {
  index: Index;
  folder: Folder;
  Preview: ComponentType<{ a: Asset }>;
  open: (path: string) => void;
  initial: string;
  focus?: { id: string; scope: string };
}) {
  const { assets } = index;
  const refs = useMemo(() => links(assets), [assets]);
  const art = useMemo(() => catalog(assets), [assets]);
  const [start] = useState(() => {
    try {
      return { plan: readPlan(folder, assets), failed: false };
    } catch {
      return { plan: { tasks: [], milestones: [] } as Plan, failed: true };
    }
  });
  const [plan, setPlan] = useState(start.plan);
  const shared = workspace(plan);
  const [pending, importPlan] = useState<Plan | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  function download() {
    const data = JSON.stringify({
      format: "gameatlas-production-1",
      project: folder.name,
      plan,
    });
    const url = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "production.gameatlas.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const [view, V] = useState(initial ? "Board" : "Overview"),
    [query, Q] = useState(""),
    [priority, P] = useState(""),
    [release, R] = useState(""),
    [feature, F] = useState("");
  const [today, D] = useState(localDay());
  const [error, E] = useState(
    start.failed
      ? "Saved planning data could not be loaded. Storage is disabled to preserve existing data."
      : "",
  );
  const [edit, B] = useState<Editor | null>(() =>
    focus
      ? ((focus.scope === "Tasks" ? plan.tasks : plan.milestones).find(
          (i) => i.id === focus.id,
        ) ?? null)
      : initial
        ? { ...newTask(), asset: refs.byPath.get(initial) ?? "", path: initial }
        : null,
  );
  const [confirm, C] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const timer = setInterval(() => D(localDay()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (edit && !dialog.current?.open) dialog.current?.showModal();
    if (!edit) {
      dialog.current?.close();
      C(false);
    }
  }, [edit]);
  const { tasks, milestones } = plan;
  const features = [
    ...new Set(tasks.map((t) => t.feature).filter(Boolean)),
  ].sort();
  const sorted = [...tasks].sort(order);
  const visible = sorted.filter(
    (t) =>
      (!release || release === t.milestone) &&
      (!priority || priority === t.priority) &&
      (!feature || feature === t.feature) &&
      [
        t.title,
        t.description,
        t.assignee,
        t.feature,
        refs.byId.get(t.asset)?.path ?? t.path,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const totals = progress(tasks, today);
  function save(next: Plan) {
    const clean = reconcile({ tasks: next.tasks, milestones: next.milestones });
    const updated = shared
      ? updateWorkspace(shared, clean, member(folder, shared))
      : clean;
    setPlan(updated);
    if (start.failed) return;
    try {
      writePlan(folder, updated);
      E("");
    } catch {
      sessions.set(folder, updated);
      E("Storage unavailable. Changes are only in memory.");
    }
  }
  function put(task: Task) {
    save({
      ...plan,
      tasks: tasks.some((t) => t.id === task.id)
        ? tasks.map((t) => (t.id === task.id ? task : t))
        : [...tasks, task],
    });
  }
  function board(m = "", f = "") {
    R(m);
    F(f);
    Q("");
    P("");
    V("Board");
  }
  function create(status: Task["status"] = "Backlog") {
    B({
      ...newTask(),
      status,
      milestone: release,
      feature,
      priority: priorities.find((p) => p === priority) ?? "Medium",
    });
  }
  function remove(item: Editor) {
    if ("title" in item)
      save({ ...plan, tasks: tasks.filter((t) => t.id !== item.id) });
    else {
      save({
        tasks: tasks.map((t) =>
          t.milestone === item.id ? { ...t, milestone: "" } : t,
        ),
        milestones: milestones.filter((m) => m.id !== item.id),
      });
      if (release === item.id) R("");
    }
    B(null);
  }
  function submit(item: Editor) {
    if ("title" in item) {
      put({ ...item, title: item.title.trim(), feature: item.feature.trim() });
      board(
        item.milestone === release ? release : "",
        item.feature === feature ? feature : "",
      );
    } else {
      const m = {
        ...item,
        name: item.name.trim(),
        version: item.version.trim(),
      };
      save({
        ...plan,
        milestones: milestones.some((x) => x.id === m.id)
          ? milestones.map((x) => (x.id === m.id ? m : x))
          : [...milestones, m],
      });
      V("Milestones");
    }
    B(null);
  }
  function due(t: Task) {
    return t.status !== "Done" && t.due && t.due < today;
  }
  function meter(items: Task[]) {
    const p = progress(items, today);
    return (
      <div className="meter">
        <progress value={p.done} max={p.total || 1} />
        <small>
          {p.done}/{p.total} done
        </small>
      </div>
    );
  }
  function card(t: Task) {
    const a = refs.byId.get(t.asset),
      m = milestones.find((m) => m.id === t.milestone);
    return (
      <div
        key={t.id}
        className="task"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("application/x-gameatlas-task", t.id);
          e.dataTransfer.effectAllowed = "move";
        }}
      >
        <button
          className="editTask"
          aria-label={"Edit " + t.title}
          onClick={() => B(t)}
        >
          <small>
            <b className={t.priority}>{t.priority}</b>
            {t.feature}
          </small>
          <b>{t.title}</b>
          {t.assignee && <small>Assigned to {t.assignee}</small>}
        </button>
        {a ? (
          <button
            className="linked"
            title={a.path}
            onClick={() => open(a.path)}
          >
            <Preview a={art.get(a.path)?.image ?? a} />
            <span>{a.path.split("/").pop()}</span>
            <ArrowUpRight />
          </button>
        ) : t.asset ? (
          <small className="late" title={t.path}>
            Missing link, relink in editor
          </small>
        ) : null}
        <small className={due(t) ? "late" : ""}>
          <CalendarDays />
          {due(t) ? "Overdue, " : ""}
          {dateLabel(t.due)}
        </small>
        {m && (
          <small>
            <Flag />
            {m.name}
          </small>
        )}
      </div>
    );
  }
  const upcoming = tasks
    .filter((t) => t.status !== "Done" && t.due)
    .sort((a, b) => a.due.localeCompare(b.due) || order(a, b));
  const tabs = ["Overview", "Board", "Milestones"];
  const existing =
    edit && [...tasks, ...milestones].some((x) => x.id === edit.id);
  return (
    <div className="production">
      <div className="prodBar">
        {tabs.map((tab, i) => {
          const Icon = [LayoutDashboard, Columns3, Flag][i];
          return (
            <button
              key={tab}
              aria-pressed={view === tab}
              onClick={() => V(tab)}
            >
              <Icon />
              {tab}
            </button>
          );
        })}
        <button
          className="secondary"
          onClick={() =>
            B({
              id: crypto.randomUUID(),
              date: "",
              version: "",
              released: false,
              name: "",
            })
          }
        >
          <Plus />
          New milestone
        </button>
        <button className="primary" onClick={() => create()}>
          <Plus />
          New task
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {shared && (
        <p>
          Team workspace / Editing as {member(folder, shared)}. Export updates
          from Team.
        </p>
      )}
      {!storeKey(folder) && !shared && (
        <div className="prodBar">
          <small>Export before reloading or switching projects.</small>
          <button onClick={download}>Export plan</button>
          <button onClick={() => picker.current?.click()}>Import plan</button>
          <input
            hidden
            ref={picker}
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const data = JSON.parse(await file.text());
                if (
                  data.format !== "gameatlas-production-1" ||
                  data.project !== folder.name
                )
                  throw Error("Select a plan for " + folder.name);
                importPlan(parsePlan(data.plan));
                E("");
              } catch (e) {
                importPlan(null);
                E(String(e));
              }
            }}
          />
          {pending && (
            <div role="alert">
              Replace this plan with {pending.tasks.length} tasks and{" "}
              {pending.milestones.length} milestones?
              <button
                onClick={() => {
                  save(pending);
                  importPlan(null);
                  board();
                }}
              >
                Replace plan
              </button>
              <button onClick={() => importPlan(null)}>Cancel import</button>
            </div>
          )}
        </div>
      )}
      {view === "Overview" && (
        <>
          <div className="prodMetrics">
            {[
              ["Open tasks", tasks.length - totals.done],
              ["Completed", totals.done],
              ["Overdue", totals.overdue],
              ["Task completion", totals.percent + "%"],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <b>{value}</b>
              </div>
            ))}
          </div>
          <div className="summaryGrid">
            <section>
              <h3>Upcoming deadlines</h3>
              {upcoming.slice(0, 7).map((t) => (
                <button key={t.id} onClick={() => B(t)}>
                  <span>{t.title}</span>
                  <small className={due(t) ? "late" : ""}>
                    {dateLabel(t.due)}
                  </small>
                </button>
              ))}
              {!upcoming.length && <p>No open tasks with deadlines.</p>}
              <button onClick={() => board()}>
                View board <ArrowUpRight />
              </button>
            </section>
            <section>
              <h3>Feature progress</h3>
              {features.map((f) => (
                <button key={f} onClick={() => board("", f)}>
                  <span>{f}</span>
                  {meter(tasks.filter((t) => t.feature === f))}
                </button>
              ))}
              {!features.length && (
                <p>
                  Assign a feature when creating a task to track its progress.
                </p>
              )}
            </section>
            <section>
              <h3>Release plan</h3>
              {milestones.map((m) => (
                <button key={m.id} onClick={() => B(m)}>
                  <span>{m.name}</span>
                  <small>{m.released ? "Released" : dateLabel(m.date)}</small>
                </button>
              ))}
              {!milestones.length && (
                <p>Create a milestone to plan your first release.</p>
              )}
            </section>
            <section>
              <h3>Project inventory</h3>
              {[
                ["Assets", assets.size],
                [
                  "Scenes",
                  [...assets.values()].filter((a) => a.kind === "Scenes")
                    .length,
                ],
                ["Scan warnings", index.warnings.length],
                [
                  "Missing task links",
                  tasks.filter((t) => t.asset && !refs.byId.has(t.asset))
                    .length,
                ],
              ].map(([label, n]) => (
                <div key={label}>
                  {label}
                  <b>{n}</b>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
      {view === "Board" && (
        <>
          <div className="prodFilters">
            <input
              type="search"
              aria-label="Search tasks"
              value={query}
              onChange={(e) => Q(e.target.value)}
              placeholder="Search tasks and assets…"
            />
            <select
              aria-label="Filter milestone"
              value={release}
              onChange={(e) => R(e.target.value)}
            >
              <option value="">All milestones</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter feature"
              value={feature}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">All features</option>
              {features.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              aria-label="Filter priority"
              value={priority}
              onChange={(e) => P(e.target.value)}
            >
              <option value="">All priorities</option>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <button onClick={() => board()}>Reset</button>
          </div>
          <div className="kanban">
            {lanes.map((lane) => {
              const laneTasks = visible.filter((t) => t.status === lane);
              return (
                <section
                  aria-label={lane}
                  key={lane}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const task = tasks.find(
                      (t) =>
                        t.id ===
                        e.dataTransfer.getData("application/x-gameatlas-task"),
                    );
                    if (task) put({ ...task, status: lane });
                  }}
                >
                  <h3>
                    {lane} ({laneTasks.length})
                    <button
                      aria-label={"Add to " + lane}
                      onClick={() => create(lane)}
                    >
                      <Plus />
                    </button>
                  </h3>
                  {laneTasks.map(card)}
                  {!laneTasks.length && <p>Drop a task here</p>}
                </section>
              );
            })}
          </div>
        </>
      )}
      {view === "Milestones" && (
        <div className="summaryGrid">
          {!milestones.length && (
            <p>Create a milestone to group tasks into a release.</p>
          )}
          {[...milestones]
            .sort((a, b) => (a.date || "z").localeCompare(b.date || "z"))
            .map((m) => {
              const work = tasks.filter((t) => t.milestone === m.id),
                p = progress(work, today);
              return (
                <section key={m.id}>
                  <h3>{m.name}</h3>
                  <p>
                    {m.version || "Unversioned"} / {dateLabel(m.date)}
                  </p>
                  {meter(work)}
                  <p
                    className={
                      !m.released && m.date && m.date < today ? "late" : ""
                    }
                  >
                    {m.released
                      ? "Released"
                      : p.ready
                        ? "Ready for release"
                        : m.date && m.date < today
                          ? "Past target date"
                          : "Planned"}
                    {p.overdue ? ", " + p.overdue + " overdue" : ""}
                  </p>
                  <button onClick={() => board(m.id)}>
                    View tasks <ArrowUpRight />
                  </button>
                  <button onClick={() => B(m)}>Edit milestone</button>
                  <button
                    disabled={!p.ready}
                    onClick={() =>
                      save({
                        ...plan,
                        milestones: milestones.map((x) =>
                          x.id === m.id ? { ...x, released: !x.released } : x,
                        ),
                      })
                    }
                  >
                    {m.released ? "Reopen milestone" : "Mark released"}
                  </button>
                </section>
              );
            })}
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={() => B(null)}
        aria-label="Production editor"
      >
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(edit);
            }}
          >
            <h2>
              {existing ? "Edit" : "New"}{" "}
              {"title" in edit ? "task" : "milestone"}
              <button type="button" aria-label="Close" onClick={() => B(null)}>
                <X />
              </button>
            </h2>
            {"title" in edit ? (
              <>
                <label>
                  Task title
                  <input
                    required
                    pattern=".*\S.*"
                    maxLength={140}
                    value={edit.title}
                    onChange={(e) => B({ ...edit, title: e.target.value })}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    value={edit.description}
                    onChange={(e) =>
                      B({ ...edit, description: e.target.value })
                    }
                  />
                </label>
                <div className="fieldPair">
                  <label>
                    Status
                    <select
                      value={edit.status}
                      onChange={(e) =>
                        B({ ...edit, status: e.target.value as Task["status"] })
                      }
                    >
                      {lanes.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Priority
                    <select
                      value={edit.priority}
                      onChange={(e) =>
                        B({
                          ...edit,
                          priority: e.target.value as Task["priority"],
                        })
                      }
                    >
                      {priorities.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Feature
                    <input
                      list="features"
                      maxLength={70}
                      value={edit.feature}
                      onChange={(e) => B({ ...edit, feature: e.target.value })}
                    />
                    <datalist id="features">
                      {features.map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </datalist>
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      value={edit.due}
                      onChange={(e) => B({ ...edit, due: e.target.value })}
                    />
                  </label>
                </div>
                {shared && (
                  <label>
                    Assignee
                    <select
                      value={edit.assignee ?? ""}
                      onChange={(e) => B({ ...edit, assignee: e.target.value })}
                    >
                      <option value="">Unassigned</option>
                      {shared.members.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Milestone
                  <select
                    value={edit.milestone}
                    onChange={(e) => B({ ...edit, milestone: e.target.value })}
                  >
                    <option value="">Unscheduled</option>
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Linked asset
                  <select
                    value={edit.asset}
                    onChange={(e) =>
                      B({
                        ...edit,
                        asset: e.target.value,
                        path: refs.byId.get(e.target.value)?.path ?? "",
                      })
                    }
                  >
                    <option value="">None</option>
                    {edit.asset && !refs.byId.has(edit.asset) && (
                      <option value={edit.asset}>Missing ({edit.path})</option>
                    )}
                    {[...refs.byId].map(([id, a]) => (
                      <option key={id} value={id}>
                        {a.path}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Milestone name
                  <input
                    required
                    pattern=".*\S.*"
                    maxLength={100}
                    value={edit.name}
                    onChange={(e) => B({ ...edit, name: e.target.value })}
                  />
                </label>
                <label>
                  Release version
                  <input
                    value={edit.version}
                    onChange={(e) => B({ ...edit, version: e.target.value })}
                  />
                </label>
                <label>
                  Target date
                  <input
                    type="date"
                    value={edit.date}
                    onChange={(e) => B({ ...edit, date: e.target.value })}
                  />
                </label>
              </>
            )}
            {confirm && (
              <p role="alert">
                {"title" in edit
                  ? "Delete this task?"
                  : "Delete this milestone? Tasks will become unscheduled."}
              </p>
            )}
            <div className="prodBar">
              {existing && (
                <button
                  type="button"
                  className="late"
                  onClick={() => (confirm ? remove(edit) : C(true))}
                >
                  <Trash2 />
                  {confirm ? "Confirm deletion" : "Delete"}
                </button>
              )}
              <button
                className="secondary"
                type="button"
                onClick={() => B(null)}
              >
                Cancel
              </button>
              <button className="primary">
                Save {"title" in edit ? "task" : "milestone"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
