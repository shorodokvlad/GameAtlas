import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Coins,
  Download,
  Gamepad2,
  Route,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import type { Asset } from "./indexer.ts";
import { escapeText } from "./design.ts";
import {
  inspectGameplay,
  describe,
  delta,
  projectBalance,
  withReport,
  type Finding,
  type Scan,
} from "./gameplay.ts";
import { saveGameplay } from "./desktop.ts";
import "./gameplay.css";
const title = (p: string) => p.split("/").pop()!;
const cached = new WeakMap<Map<string, Asset>, Finding[]>();
type Open = (path: string) => void;
function Source({
  item,
  open,
}: {
  item: { path: string; line: number };
  open: Open;
}) {
  return (
    <button
      className="origin"
      title={item.path}
      onClick={() => open(item.path)}
    >
      {title(item.path)} #{item.line}
      <ArrowUpRight />
    </button>
  );
}
function identity(f: Finding) {
  return (f.owner || f.path) + "." + f.name;
}
function Scenario({
  actions,
  initial,
  open,
}: {
  actions: Finding[];
  initial: number | undefined;
  open: Open;
}) {
  const [base, B] = useState(String(initial ?? 0));
  const [counts, C] = useState(() => actions.map(() => 0));
  const value =
    base === "" ? null : projectBalance(Number(base), actions, counts);
  function side(incoming: boolean) {
    return (
      <div className="flowSide">
        <h3>{incoming ? "Gains" : "Costs"}</h3>
        {actions.map((a, i) => {
          const n = delta(a);
          if ((n === null ? a.kind === "add" : n >= 0) !== incoming)
            return null;
          return (
            <div className="move" key={i}>
              <div>
                <b>{a.method || a.name}</b>
                <strong>
                  {n === null ? "Variable" : (n > 0 ? "+" : "") + n}
                </strong>
              </div>
              <Source item={a} open={open} />
              <label>
                Actions
                <input
                  type="number"
                  min="0"
                  step="1"
                  aria-label={(a.method || a.name) + " actions"}
                  value={Number.isNaN(counts[i]) ? "" : counts[i]}
                  onChange={(e) => {
                    const amount = e.target.valueAsNumber;
                    C(counts.map((v, j) => (j === i ? amount : v)));
                  }}
                />
              </label>
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <>
      <div className="flow">
        {side(true)}
        <ArrowRight />
        <div className="wallet">
          <Coins />
          <h2>{actions[0].name}</h2>
          <label>
            Starting amount
            <input
              type="number"
              step="any"
              value={base}
              onChange={(e) => B(e.target.value)}
            />
          </label>
          <small>Projected balance</small>
          <output>
            {value === null ? "Unknown" : Number(value.toPrecision(10))}
          </output>
          <button
            onClick={() => {
              B(String(initial ?? 0));
              C(actions.map(() => 0));
            }}
          >
            Reset scenario
          </button>
        </div>
        <ArrowRight />
        {side(false)}
      </div>
      <p>
        Each count repeats one listed change. Variable amounts make the result
        unknown when used. This scenario ignores runtime conditions, caps and
        action order.
      </p>
    </>
  );
}
function exportText(project: string, scan: Scan, items: Finding[]) {
  const lines = [
    "# " + escapeText(project) + " gameplay report",
    "",
    "Static findings only. Check behavior in Unity. " +
      scan.skipped.length +
      " files skipped.",
    "",
  ];
  for (const category of new Set(items.map((f) => f.category))) {
    lines.push("## " + category, "");
    for (const f of items.filter((x) => x.category === category))
      lines.push(
        "- " +
          escapeText(describe(f)) +
          " (" +
          f.source +
          ", " +
          escapeText(f.path) +
          ", line " +
          f.line +
          ")",
      );
    lines.push("");
  }
  lines.push("## Progression", "");
  for (const step of scan.steps)
    lines.push(
      "- " +
        escapeText(step.from) +
        " → " +
        escapeText(step.to) +
        " (" +
        escapeText(step.field) +
        ", " +
        escapeText(step.path) +
        ", line " +
        step.line +
        ")",
    );
  return lines.join("\n");
}
export function GameplayView({
  assets,
  open,
  project,
}: {
  assets: Map<string, Asset>;
  open: Open;
  project: string;
}) {
  const [state, S] = useState<{ assets: Map<string, Asset>; scan: Scan }>();
  const [report, R] = useState<Finding[]>();
  const [tab, T] = useState(0),
    [choice, F] = useState(""),
    [error, E] = useState(""),
    [limit, L] = useState(60);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    inspectGameplay(assets, controller.signal).then((scan) => {
      if (!controller.signal.aborted) {
        S({ assets, scan });
        R(cached.get(assets));
        E("");
      }
    });
    return () => controller.abort();
  }, [assets]);
  if (!state || state.assets !== assets)
    return <p role="status">Reading project scripts and serialized data…</p>;
  const { scan } = state;
  const items = report ?? scan.results;
  const moves = items.filter((f) => f.kind === "add" || f.kind === "subtract");
  const values = items.filter((f) => f.kind === "value");
  const resources = [...new Set(moves.map(identity))].sort();
  const fields = [...new Set(values.map((f) => f.name))].sort();
  const categories = [...new Set(items.map((f) => f.category))].sort();
  const resource = resources.includes(choice) ? choice : resources[0];
  const actions = moves.filter((f) => identity(f) === resource);
  const field = fields.includes(choice)
    ? choice
    : fields.includes("maxHealth")
      ? "maxHealth"
      : fields[0];
  const stats = values
    .filter((f) => f.name === field)
    .sort((a, b) => b.amount! - a.amount!);
  const largest = stats.reduce((n, f) => Math.max(n, Math.abs(f.amount!)), 1);
  const list = items.filter((f) => !choice || choice === f.category);
  const count = [list.length, 0, scan.steps.length, stats.length][tab];
  const tabs = ["Mechanics", "Resource flows", "Progression", "Balance"];
  const options = tab === 0 ? categories : tab === 1 ? resources : fields;
  async function download() {
    try {
      await saveGameplay(exportText(project, scan, items));
    } catch (e) {
      E(String(e));
    }
  }
  return (
    <div className="gameplay">
      <div className="gameActions">
        <small>
          {report ? "Roslyn report" : "Local scan"} / {scan.hashes.size} scripts
        </small>
        {report && (
          <button
            onClick={() => {
              cached.delete(assets);
              R(undefined);
              F("");
            }}
          >
            Use local scan
          </button>
        )}
        <button onClick={() => input.current?.click()}>
          <Upload />
          Import Roslyn report
        </button>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const parsed = withReport(scan, await file.text());
              cached.set(assets, parsed);
              R(parsed);
              F("");
              E("");
            } catch (e) {
              E(String(e));
            }
          }}
        />
        <button className="primary" onClick={download}>
          <Download />
          Export Markdown
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>How findings are collected</summary>
        Script hints use names and simple assignments. For compiler-resolved
        fields and constants, run{" "}
        <code>npm run analyze -- "/path/to/project"</code> from GameAtlas and
        import its JSON. Categories remain estimates. No game code runs.
        {scan.skipped.map((p) => (
          <p key={p}>Skipped {p}</p>
        ))}
      </details>
      {scan.skipped.length > 0 && (
        <p>{scan.skipped.length} files skipped. See collection details.</p>
      )}
      <div className="gameTabs">
        {tabs.map((name, i) => {
          const Icon = [Gamepad2, Coins, Route, SlidersHorizontal][i];
          return (
            <button
              aria-pressed={tab === i}
              key={name}
              onClick={() => {
                T(i);
                F("");
                L(60);
              }}
            >
              <Icon />
              <b>
                {
                  [
                    categories.length,
                    resources.length,
                    scan.steps.length,
                    fields.length,
                  ][i]
                }
              </b>
              <span>{name}</span>
            </button>
          );
        })}
      </div>
      <div className="gameActions">
        <h2>{tabs[tab]}</h2>
        {tab !== 2 && options.length > 0 && (
          <select
            aria-label={
              ["Mechanic category", "Resource", "", "Balance field"][tab]
            }
            value={tab === 0 ? choice : tab === 1 ? resource : field}
            onChange={(e) => {
              F(e.target.value);
              L(60);
            }}
          >
            {tab === 0 && <option value="">All categories</option>}
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )}
      </div>
      {tab === 0 &&
        list.slice(0, limit).map((f, i) => (
          <div className="signal" key={i}>
            <div>
              <small>
                {f.category} / {f.source}
              </small>
              <b>{describe(f)}</b>
            </div>
            <Source item={f} open={open} />
          </div>
        ))}
      {tab === 1 && actions.length > 0 && (
        <Scenario
          key={resource + String(!!report)}
          actions={actions}
          initial={
            values.find((f) => identity(f) === resource)?.amount ?? undefined
          }
          open={open}
        />
      )}
      {tab === 2 && (
        <>
          <p>
            Arrows follow explicit quest, unlock or prerequisite fields. Runtime
            conditions may change the order.
          </p>
          {scan.steps.slice(0, limit).map((s, i) => (
            <div className="signal" key={i}>
              <div>
                <small>{s.field}</small>
                <div className="step">
                  <button title={s.from} onClick={() => open(s.from)}>
                    {title(s.from)}
                  </button>
                  <ArrowRight />
                  <button title={s.to} onClick={() => open(s.to)}>
                    {title(s.to)}
                  </button>
                </div>
              </div>
              <Source item={s} open={open} />
            </div>
          ))}
        </>
      )}
      {tab === 3 && (
        <>
          <p>
            Compare numeric defaults with the same field name. Check units and
            overrides before tuning.
          </p>
          {stats.slice(0, limit).map((f, i) => (
            <div className="signal" key={i}>
              <div className="gauge">
                <small>
                  {f.source} / {f.path}
                </small>
                <b>
                  {f.name} = {f.amount}
                </b>
                <progress value={Math.abs(f.amount!)} max={largest} />
              </div>
              <Source item={f} open={open} />
            </div>
          ))}
        </>
      )}
      {!(tab === 1 ? actions.length : count) && (
        <p>No matching evidence in the scanned files.</p>
      )}
      {count > limit && (
        <button onClick={() => L(limit + 60)}>Load more</button>
      )}
    </div>
  );
}
