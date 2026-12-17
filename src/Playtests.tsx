import { useEffect, useState, useRef } from "react";
import { Footprints } from "lucide-react";
import { demo, demoRuns } from "./demo.ts";
import type { Folder } from "./folder.ts";
import { pollPlaytest, savePlaytest } from "./desktop.ts";
import {
  parseRun,
  summarize,
  density,
  type Run,
  type Sample,
} from "./playtest.ts";
import "./playtests.css";

const history = new WeakMap<Folder, Run[]>();
const number = (n: number | null) =>
  n === null ? "N/A" : String(Number(n.toFixed(2)));
function Chart({
  samples,
  field,
  title,
}: {
  samples: Sample[];
  field: "fps" | "coins" | "hp";
  title: string;
}) {
  const valid = (s: Sample) =>
    field === "fps" || (field === "coins" ? s.coinsKnown : s.healthKnown);
  const values = samples.filter(valid).map((s) => s[field]);
  const min = Math.min(...values),
    max = Math.max(...values);
  return (
    <section>
      <strong>{title}</strong>
      <small>
        {values.length ? number(min) + " to " + number(max) : "Unavailable"}
      </small>
      {values.length > 0 && (
        <svg viewBox="0 0 480 62" role="img" aria-label={title + " over time"}>
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            d={samples
              .map((s, i) =>
                valid(s)
                  ? (i &&
                    valid(samples[i - 1]) &&
                    samples[i - 1].actor === s.actor
                      ? "L"
                      : "M") +
                    (s.t * 480) / (samples.at(-1)!.t || 1) +
                    " " +
                    (max === min
                      ? 31
                      : 58 - ((s[field] - min) * 54) / (max - min))
                  : "",
              )
              .join(" ")}
          />
        </svg>
      )}
    </section>
  );
}
function Heat({ samples }: { samples: Sample[] }) {
  const scenes = [...new Set(samples.map((s) => s.scene))];
  const [scene, S] = useState(scenes[0]),
    [axis, A] = useState<"y" | "z">("y");
  const points = samples.filter(
    (s) => s.scene === (scenes.includes(scene) ? scene : scenes[0]),
  );
  const { cells, left, bottom, width, height } = density(points, axis);
  const peak = Math.max(...cells);
  return (
    <section className="heat">
      <div className="gameActions">
        <h3>
          <Footprints /> Movement
        </h3>
        <select
          aria-label="Recorded scene"
          value={scene}
          onChange={(e) => S(e.target.value)}
        >
          {scenes.map((s) => (
            <option key={s} value={s}>
              {s || "Untitled"}
            </option>
          ))}
        </select>
        <select
          aria-label="Projection"
          value={axis}
          onChange={(e) => A(e.target.value as "y" | "z")}
        >
          <option value="y">XY</option>
          <option value="z">XZ</option>
        </select>
      </div>
      <svg
        viewBox="0 0 640 320"
        role="img"
        aria-label={"Movement heatmap for " + points.length + " samples"}
      >
        {cells.map((n, i) => (
          <rect
            key={i}
            x={(i % 32) * 20}
            y={Math.floor(i / 32) * 20}
            width="18"
            height="18"
            rx="3"
            fill={n === peak ? "#ffce87" : n ? "#50e5bf" : "#242d3b"}
            opacity={n ? 0.25 + (0.75 * n) / peak : 1}
          >
            <title>{n} samples</title>
          </rect>
        ))}
      </svg>
      <small>
        X {number(left)} to {number(left + width)}, {axis.toUpperCase()}{" "}
        {number(bottom)} to {number(bottom + height)}
      </small>
      <p>Brighter cells have more samples. Gold marks the peak ({peak}).</p>
    </section>
  );
}
export function Playtests({ folder }: { folder: Folder }) {
  const [runs, R] = useState<Run[]>(
    () => history.get(folder) ?? (folder === demo ? demoRuns() : []),
  );
  const [selected, S] = useState(""),
    [compare, C] = useState(runs[1]?.id ?? ""),
    [status, T] = useState(""),
    [error, E] = useState("");
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    history.set(folder, runs);
  }, [folder, runs]);
  useEffect(() => {
    const root = folder.root;
    if (!root) return;
    let stopped = false,
      timer: number;
    async function poll() {
      try {
        const next = parseRun(await pollPlaytest(root!));
        if (stopped) return;
        T(next.active ? "Recording in Unity" : "Recording stopped");
        if (next.samples.length)
          R((old) =>
            [next, ...old.filter((r) => r.id !== next.id)].slice(0, 12),
          );
      } catch {
        if (!stopped) T("No live recording. Showing retained samples.");
      }
      if (!stopped) timer = window.setTimeout(poll, 1500);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [folder]);
  const run = runs.find((r) => r.id === selected) ?? runs[0];
  const other = runs.find((r) => r.id === compare && r !== run);
  const { metrics, events } = summarize(run?.samples ?? []);
  const baseline = other && summarize(other.samples).metrics;
  const option = (r: Run) => (
    <option key={r.id} value={r.id}>
      {new Date(r.started).toLocaleString()} / {r.samples.length} samples
    </option>
  );
  return (
    <div className="gameplay playtests">
      <div className="gameActions">
        <small role="status">
          {folder === demo
            ? "Emberfall sample recordings"
            : folder.root
              ? status
              : "Import a recording from GameAtlas for Mac."}
        </small>

        <button className="outline" onClick={() => file.current?.click()}>
          Import session
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 2 * 1024 * 1024)
                throw Error("Session exceeds 2 MiB");
              const next = parseRun(JSON.parse(await f.text()));
              if (!next.samples.length) throw Error("No samples");
              next.active = false;
              R((old) =>
                [next, ...old.filter((r) => r.id !== next.id)].slice(0, 12),
              );
              S(next.id);
              E("");
            } catch {
              E("Choose a valid GameAtlas session with samples, up to 2 MiB.");
            }
          }}
        />
        {run && (
          <button
            className="primary"
            onClick={() => {
              E("");
              savePlaytest(
                run.id,
                JSON.stringify({ ...run, active: false }),
              ).catch((e) => E(String(e)));
            }}
          >
            Export session
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <details open={!run}>
        <summary>Recording and measurement limits</summary>In Unity enable Live
        connection, enter Play Mode and choose Tools / GameAtlas / Record
        playtest with a tagged Player. Keep this view open on Mac. Export before
        closing the project. Health drops, crossings to zero, currency changes
        and quest increments are inferred between samples on the same actor. N/A
        means insufficient data. Short events can be missed.
      </details>
      {run && (
        <>
          <div className="gameActions">
            <label>
              Session{" "}
              <select value={selected} onChange={(e) => S(e.target.value)}>
                <option value="">Latest recording</option>
                {runs.map(option)}
              </select>
            </label>
            <label>
              Compare with{" "}
              <select
                value={other?.id ?? ""}
                onChange={(e) => C(e.target.value)}
              >
                <option value="">None</option>
                {runs.filter((r) => r !== run).map(option)}
              </select>
            </label>
          </div>
          <div className="runGrid">
            <Heat key={run.id} samples={run.samples} />
            <section>
              <h3>Session comparison</h3>
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Selected</th>
                    {baseline && (
                      <>
                        <th>Baseline</th>
                        <th>Change</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(metrics) as (keyof typeof metrics)[]).map(
                    (k) => {
                      const a = metrics[k],
                        b = baseline?.[k] ?? null;
                      return (
                        <tr key={k}>
                          <th>{k}</th>
                          <td>{number(a)}</td>
                          {baseline && (
                            <>
                              <td>{number(b)}</td>
                              <td>
                                {a === null || b === null
                                  ? "N/A"
                                  : (a > b ? "+" : "") + number(a - b)}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </section>
          </div>
          <div className="runPlots">
            <Chart
              samples={run.samples}
              field="fps"
              title="Frames per second"
            />
            <Chart samples={run.samples} field="hp" title="Health" />
            <Chart samples={run.samples} field="coins" title="Currency" />
          </div>
          <section>
            <h3>Recent changes</h3>
            {events.length === 0
              ? "No observed changes"
              : events
                  .slice(-60)
                  .reverse()
                  .map((e, i) => (
                    <p key={i}>
                      {number(e.t)}s / {e.label}
                    </p>
                  ))}
          </section>
        </>
      )}
    </div>
  );
}
