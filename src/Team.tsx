import { useMemo, useState, useRef } from "react";
import {
  Download,
  Upload,
  UserPlus,
  MessageSquare,
  History,
  Users,
} from "lucide-react";
import { member, readPlan, workspace, writePlan } from "./Production.tsx";
import { links, type Plan } from "./production.ts";
import type { Asset } from "./indexer.ts";
import type { Folder } from "./folder.ts";
import { demo } from "./demo.ts";
import { saveWorkspace } from "./desktop.ts";
import {
  comment,
  createWorkspace,
  exportWorkspace,
  merge,
  parseWorkspace,
  updateWorkspace,
  type Workspace,
} from "./team.ts";
import "./team.css";
export function Team({
  assets,
  folder,
  initial,
  open,
  board,
}: {
  assets: Map<string, Asset>;
  folder: Folder;
  initial: string;
  open: (path: string) => void;
  board: () => void;
}) {
  const [plan, setPlan] = useState<Plan | undefined>(() => {
    try {
      return readPlan(folder, assets);
    } catch {
      return undefined;
    }
  });
  const w = plan && workspace(plan);
  const { byId, byPath } = useMemo(() => links(assets), [assets]);
  const [actor, A] = useState(() => (w ? member(folder, w) : ""));
  const [name, N] = useState(""),
    [body, B] = useState(""),
    [asset, S] = useState(
      byPath.get(initial) ?? byId.keys().next().value ?? "",
    );
  const [incoming, I] = useState<Workspace>(),
    [choices, C] = useState(new Map<string, boolean>()),
    [error, E] = useState(""),
    [filter, F] = useState(""),
    [all, H] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const review = useMemo(
    () => (w && incoming ? merge(w, incoming, choices, actor) : undefined),
    [w, incoming, choices, actor],
  );
  if (!plan)
    return (
      <p role="alert">
        Cannot read the existing production plan. No changes were made.
      </p>
    );
  function save(next: Workspace, author = actor) {
    try {
      const clean = parseWorkspace(next, folder.name);
      writePlan(folder, clean, author);
      setPlan(clean);
      A(author);
      E("");
      return true;
    } catch (e) {
      E(String(e));
      return false;
    }
  }
  function change(patch: Parameters<typeof updateWorkspace>[1]) {
    if (w) return save(updateWorkspace(w, patch, actor));
  }
  const threads = w?.comments.filter((c) => all || c.asset === asset) ?? [];
  const tasks =
    w?.tasks.filter(
      (t) => !filter || (filter === "-" ? !t.assignee : t.assignee === filter),
    ) ?? [];
  const selected = byId.get(asset);
  return (
    <div className="team">
      <div className="teamBar">
        <small>
          {folder.name} /{" "}
          {w ? "Workspace " + w.id.slice(0, 8) : "Local production plan"}
        </small>
        {w && (
          <label>
            Editing as{" "}
            <select value={actor} onChange={(e) => save(w, e.target.value)}>
              {w.members.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        )}
        <button onClick={() => picker.current?.click()}>
          <Upload />
          Import workspace
        </button>
        <input
          hidden
          ref={picker}
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 16 * 1024 * 1024)
                throw Error("Workspace exceeds 16 MiB.");
              const data = parseWorkspace(
                JSON.parse(await f.text()),
                folder.name,
              );
              if (w && w.id !== data.id)
                throw Error("This file belongs to another workspace.");
              I(data);
              C(new Map());
              E("");
              if (!w) A(data.members[0]);
            } catch (e) {
              I(undefined);
              E(String(e));
            }
          }}
        />
        {w && (
          <button
            className="primary"
            onClick={() =>
              saveWorkspace(exportWorkspace(w)).catch((e) => E(String(e)))
            }
          >
            <Download />
            Export workspace
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>How sharing works</summary>Export a JSON file to a separate
        shared folder or Git repository. Teammates import that file into the
        same project and select their name. Import their updates before
        exporting the merged result. Names identify contributors locally and do
        not authenticate them. Exports include production data, member names,
        asset paths, comments and activity.
      </details>
      {!folder.root && folder !== demo && (
        <p>
          Browser session only. Export before closing or switching projects.
        </p>
      )}
      {incoming ? (
        <section>
          <h2>Review incoming workspace</h2>
          <p>
            {incoming.members.length} members / {incoming.tasks.length} tasks /{" "}
            {incoming.milestones.length} milestones / {incoming.comments.length}{" "}
            comments
          </p>
          {!w && (
            <>
              <p>
                Joining replaces your local production plan ({plan.tasks.length}{" "}
                tasks, {plan.milestones.length} milestones). Other project data
                stays unchanged.
              </p>
              <label>
                Join as
                <select value={actor} onChange={(e) => A(e.target.value)}>
                  {incoming.members.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {review && (
            <>
              <p>
                {review.accepted} incoming record changes /{" "}
                {review.conflicts.length} conflicts
              </p>
              {review.conflicts.map((c) => (
                <fieldset key={c.key}>
                  <legend>{c.key.split("/")[0]} conflict</legend>
                  <div className="teamGrid">
                    {[false, true].map((remote) => (
                      <label key={String(remote)}>
                        <input
                          type="radio"
                          name={c.key}
                          checked={choices.get(c.key) === remote}
                          onChange={() =>
                            C(new Map(choices).set(c.key, remote))
                          }
                        />
                        {remote ? "Keep incoming" : "Keep local"}
                        <pre>
                          {JSON.stringify(
                            remote ? c.incoming : c.local,
                            null,
                            2,
                          ) ?? "Deleted"}
                        </pre>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {review.detached.length > 0 && (
                <p>
                  Removed milestones leave these tasks unscheduled /{" "}
                  {review.detached.join(", ")}
                </p>
              )}
            </>
          )}
          <details>
            <summary>Inspect incoming records</summary>
            <pre>{exportWorkspace(incoming)}</pre>
          </details>
          <div className="teamBar">
            <button
              className="primary"
              disabled={review?.conflicts.some((c) => !choices.has(c.key))}
              onClick={() => {
                if (save(review?.result ?? incoming)) I(undefined);
              }}
            >
              {w ? "Apply merge" : "Join and replace plan"}
            </button>
            <button onClick={() => I(undefined)}>Cancel import</button>
          </div>
        </section>
      ) : !w ? (
        <section>
          <h2>Start a shared workspace</h2>
          <p>
            Keep your {plan.tasks.length} tasks and {plan.milestones.length}{" "}
            milestones. Add members and share assignments and feedback through a
            workspace file.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                name.trim() &&
                save(
                  createWorkspace(plan, folder.name, name.trim()),
                  name.trim(),
                )
              )
                N("");
            }}
          >
            <input
              aria-label="Your name"
              placeholder="Your name"
              maxLength={80}
              required
              value={name}
              onChange={(e) => N(e.target.value)}
            />
            <button className="primary" disabled={!name.trim()}>
              Create workspace
            </button>
          </form>
        </section>
      ) : (
        <div className="teamGrid">
          <div>
            <section>
              <h3>
                <Users />
                Members ({w.members.length})
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = name.trim();
                  if (
                    !n ||
                    w.members.some((m) => m.toLowerCase() === n.toLowerCase())
                  ) {
                    E("Enter a unique member name.");
                    return;
                  }
                  if (change({ members: [...w.members, n] })) N("");
                }}
              >
                <input
                  placeholder="Member name"
                  aria-label="Member name"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => N(e.target.value)}
                />
                <button>
                  <UserPlus />
                  Add member
                </button>
              </form>
              {w.members.map((m) => (
                <div className="teamRow" key={m}>
                  <b>{m}</b>
                  <small>
                    {
                      w.tasks.filter(
                        (t) => t.assignee === m && t.status !== "Done",
                      ).length
                    }{" "}
                    open tasks
                  </small>
                </div>
              ))}
            </section>
            <section>
              <h3>
                Assignments <button onClick={board}>Open production</button>
              </h3>
              <select
                aria-label="Filter assignments"
                value={filter}
                onChange={(e) => F(e.target.value)}
              >
                <option value="">All tasks</option>
                <option value="-">Unassigned</option>
                {w.members.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              {!tasks.length && (
                <p>No matching tasks. Create tasks in Production.</p>
              )}
              {tasks.map((t) => (
                <div className="teamRow" key={t.id}>
                  <div>
                    {t.title}
                    <small>
                      {t.status} / {t.priority}
                    </small>
                  </div>
                  <select
                    aria-label={"Assign " + t.title}
                    value={t.assignee ?? ""}
                    onChange={(e) =>
                      change({
                        tasks: w.tasks.map((item) =>
                          item === t
                            ? { ...t, assignee: e.target.value }
                            : item,
                        ),
                      })
                    }
                  >
                    <option value="">Unassigned</option>
                    {w.members.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              ))}
            </section>
          </div>
          <div>
            <section>
              <h3>
                <MessageSquare />
                Asset feedback
              </h3>
              <select
                aria-label="Feedback asset"
                value={asset}
                onChange={(e) => {
                  S(e.target.value);
                  H(false);
                }}
              >
                {[...byId].map(([id, a]) => (
                  <option key={id} value={id}>
                    {a.path}
                  </option>
                ))}
              </select>
              <textarea
                aria-label="Feedback"
                placeholder="What should change?"
                maxLength={3000}
                value={body}
                onChange={(e) => B(e.target.value)}
              />
              <div className="teamBar">
                <label>
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={(e) => H(e.target.checked)}
                  />
                  All assets
                </label>
                <button
                  className="primary"
                  disabled={!selected || !body.trim()}
                  onClick={() => {
                    if (
                      selected &&
                      change({
                        comments: [
                          ...w.comments,
                          comment(asset, selected.path, actor, body),
                        ],
                      })
                    )
                      B("");
                  }}
                >
                  Post comment
                </button>
              </div>
              {!threads.length && <small>No comments yet.</small>}
              {threads
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((c) => {
                  const file = byId.get(c.asset);
                  return (
                    <article key={c.id}>
                      <b>{c.author}</b>
                      <small>
                        {new Date(c.date).toLocaleString()} /{" "}
                        {c.resolved ? "Resolved" : "Open"}
                      </small>
                      <button
                        disabled={!file}
                        onClick={() => file && open(file.path)}
                      >
                        {file?.path ?? "Missing / " + c.path}
                      </button>
                      <p>{c.body}</p>
                      <button
                        onClick={() =>
                          change({
                            comments: w.comments.map((x) =>
                              x === c ? { ...c, resolved: !c.resolved } : x,
                            ),
                          })
                        }
                      >
                        {c.resolved ? "Reopen" : "Resolve"}
                      </button>
                    </article>
                  );
                })}
            </section>
            <section>
              <h3>
                <History />
                Activity
              </h3>
              <div className="teamLog">
                {[...w.events]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((e) => (
                    <article key={e.id}>
                      {e.action}
                      <small>
                        {e.author} / {new Date(e.date).toLocaleString()}
                      </small>
                    </article>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
