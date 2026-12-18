import { useState, useRef, useMemo } from "react";
import { Camera, Download, Upload, GitCommitHorizontal } from "lucide-react";
import { changes, readHistory, snapshot, type Snapshot } from "./history.ts";
import type { Index } from "./indexer.ts";
import "./timeline.css";

const empty: Snapshot = {
  title: "Empty project",
  date: "",
  files: [],
  warnings: 0,
};
export function sample(index: Index) {
  const latest = snapshot(
    index.assets,
    "Balance pickups",
    0,
    "2026-03-19T12:00Z",
  );
  const middle = {
    ...latest,
    title: "Open the Keep",
    date: "2026-03-15T12:00Z",
    files: latest.files
      .filter((f) => !f.path.includes("Upgrade"))
      .map((f) =>
        f.path.endsWith("Pickup.cs") ? { ...f, stamp: "early" } : f,
      ),
  };
  middle.files.push({
    path: "Assets/Scripts/OldLoot.cs",
    category: "Items",
    locations: [],
    stamp: "prototype",
  });
  const first = {
    ...middle,
    title: "Forest prototype",
    date: "2026-03-10T12:00Z",
    files: middle.files
      .filter(
        (f) =>
          !f.path.includes("Keep.unity") &&
          !f.path.includes("InventoryManager"),
      )
      .map((f) => ({
        ...f,
        locations: f.locations.filter((l) => !l.endsWith("Keep.unity")),
      })),
  };
  return [latest, middle, first];
}
export type Session = {
  local: Snapshot[];
  external?: Snapshot[];
  source?: string;
};
export function Timeline({
  index,
  demo,
  native,
  session,
  save,
}: {
  index: Index;
  demo: boolean;
  native?: { git: Snapshot[]; status: string };
  session: Session;
  save: (s: Session) => void;
}) {
  const [mode, setMode] = useState<"git" | "local">("local");
  const unity = index.engine === "Unity";
  const git = unity && mode === "git" && native;
  const [error, E] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const history = useMemo(
    () =>
      session.external ??
      (git
        ? git.git
        : demo
          ? [...session.local, ...sample(index)]
          : session.local),
    [session, index, demo, git],
  );
  function capture() {
    setMode("local");
    const title = "Snapshot " + (session.local.length + 1);
    save({
      local: [
        snapshot(index.assets, title, index.warnings.length),
        ...session.local,
      ],
    });
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ format: "gameatlas-1", snapshots: history })],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "history.gameatlas.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="history">
      {unity && native && !session.external && (
        <div className="nativeHistory">
          <button aria-pressed={!git} onClick={() => setMode("local")}>
            Snapshots
          </button>
          <button aria-pressed={!!git} onClick={() => setMode("git")}>
            Git commits ({native.git.length})
          </button>
          <small>{native.status}</small>
        </div>
      )}
      <div className="actions">
        {session.external ? (
          <button onClick={() => save({ local: session.local })}>
            Return to project
          </button>
        ) : (
          <button className="primary" onClick={capture}>
            <Camera />
            Capture snapshot
          </button>
        )}
        <button onClick={() => file.current?.click()}>
          <Upload />
          Import history
        </button>
        <input
          hidden
          type="file"
          accept=".json"
          ref={file}
          onChange={async (e) => {
            const selected = e.target.files?.[0];
            e.target.value = "";
            if (!selected) return;
            try {
              const external = readHistory(await selected.text());
              save({ ...session, external, source: selected.name });
              E("");
            } catch {
              E("Could not read this history. Choose a GameAtlas JSON export.");
            }
          }}
        />
        <button disabled={!history.length} onClick={download}>
          <Download />
          Export
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        {session.source
          ? "Viewing " + session.source
          : native
            ? git
              ? "Checking the last 20 commits affecting Assets every 20 seconds"
              : "Snapshots saved on this Mac"
            : demo
              ? "Emberfall sample history"
              : "Local session. Export before reloading or switching projects to keep snapshots."}
      </p>
      {unity && !native && (
        <details>
          <summary>Load Git commits</summary>Run{" "}
          <code>npm run history -- "/path/to/Unity project"</code> in the
          GameAtlas repository. Import the generated .gameatlas.json file here.
        </details>
      )}
      {history.length ? (
        <Compare
          key={(session.source ?? mode) + history.length}
          history={history}
        />
      ) : (
        <p>Capture your first snapshot or import a Git history file.</p>
      )}
    </div>
  );
}
function Compare({ history }: { history: Snapshot[] }) {
  const [to, T] = useState(0),
    [from, F] = useState(1),
    [category, C] = useState(""),
    [location, L] = useState(""),
    [status, S] = useState(""),
    [limit, M] = useState(60);
  const target = history[to] ?? history[0],
    base = history[from] ?? empty;
  const delta = useMemo(() => changes(base, target), [base, target]);
  const scoped = delta.filter(
    (c) =>
      (!category || c.category === category) &&
      (!location || c.locations.includes(location)),
  );
  const visible = scoped.filter((c) => !status || status === c.status);
  function reset() {
    C("");
    L("");
    S("");
    M(60);
  }
  return (
    <div className="compare">
      <div className="revisions">
        <h3>Timeline</h3>
        {history.map((s, i) => (
          <button
            key={i}
            aria-pressed={i === to}
            onClick={() => {
              T(i);
              F(i + 1);
              reset();
            }}
          >
            <GitCommitHorizontal />
            <span>
              {s.title}
              <small>
                {s.date.slice(0, 10)}, {s.files.length} files
              </small>
            </span>
          </button>
        ))}
      </div>
      <div className="diff">
        <h2>{target.title}</h2>
        <label>Compare against</label>
        <select
          aria-label="Compare against"
          value={from}
          onChange={(e) => {
            F(+e.target.value);
            reset();
          }}
        >
          {[...history, empty].map((s, i) => (
            <option value={i} key={i} disabled={i <= to}>
              {s.title}
            </option>
          ))}
        </select>
        {base.warnings + target.warnings > 0 && (
          <p>Scan warnings may affect reference coverage.</p>
        )}
        <div className="scopes">
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => {
              C(e.target.value);
              S("");
            }}
          >
            <option value="">All categories</option>
            {[...new Set(delta.map((c) => c.category))].sort().map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select
            aria-label="Location"
            value={location}
            onChange={(e) => {
              L(e.target.value);
              S("");
            }}
          >
            <option value="">All locations</option>
            {[...new Set(delta.flatMap((c) => c.locations))].sort().map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <div className="metrics">
          {["Added", "Modified", "Removed", "Reclassified"].map((g) => (
            <button
              key={g}
              className={g}
              aria-pressed={status === g}
              onClick={() => S(status === g ? "" : g)}
            >
              <b>{scoped.filter((c) => c.status === g).length}</b>
              {g}
            </button>
          ))}
        </div>
        <h3>Asset changes ({visible.length})</h3>
        {visible.slice(0, limit).map((c) => (
          <div className="change" key={c.path}>
            <strong className={c.status}>{c.status}</strong>
            <div>
              {c.path}
              <small>
                {c.category},{" "}
                {c.locations.map((l) => l.split("/").pop()).join(", ") ||
                  "No indexed scene"}
              </small>
            </div>
          </div>
        ))}
        {!visible.length && <p>No changes for this comparison and filter.</p>}
        {visible.length > limit && (
          <button onClick={() => M(limit + 60)}>Load more</button>
        )}
      </div>
    </div>
  );
}
