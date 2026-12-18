import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  Position,
} from "@xyflow/react";
import { useEffect, useState } from "react";
import { ArrowRight, FileJson, GitFork } from "lucide-react";
import { knowledge, trace, type Knowledge } from "./knowledge.ts";
import type { Source } from "./indexer.ts";
import "./knowledge.css";
export function KnowledgeView({ source }: { source?: Source }) {
  const [data, setData] = useState<Knowledge>(),
    [error, fail] = useState(""),
    [file, choose] = useState<File>();
  const [query, search] = useState(""),
    [kind, filter] = useState(""),
    [focus, select] = useState("");
  const [radius, distance] = useState(1);
  const input = file ?? source;
  useEffect(() => {
    let active = true;
    fail("");
    setData(undefined);
    if (input)
      void (async () => {
        if (input.size > 4194304) throw Error("Graph exceeds 4 MiB");
        const blob = input instanceof File ? input : await input.read();
        const graph = knowledge(JSON.parse(await blob.text()));
        if (active) setData(graph);
      })().catch((e) => {
        if (active) fail(String(e));
      });
    return () => {
      active = false;
    };
  }, [input]);
  const matches =
    data?.nodes.filter(
      (n) =>
        (!kind || n.kind === kind) &&
        (n.label + " " + n.detail + " " + n.id)
          .toLowerCase()
          .includes(query.toLowerCase()),
    ) ?? [];
  const current = data?.nodes.find((n) => n.id === focus) ?? matches[0];
  const lookup = new Map(data?.nodes.map((n) => [n.id, n]));
  function diagram() {
    if (!current || !data) return;
    const left = trace(data, current.id, true),
      right = trace(data, current.id, false);
    const columns = new Map<number, string[]>();
    for (const id of new Set([...left.keys(), ...right.keys()])) {
      const col = left.has(id) ? -left.get(id)! : right.get(id)!;
      if (Math.abs(col) > radius) continue;
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col)!.push(id);
    }
    const nodes = [...columns].flatMap(([col, ids]) =>
      ids.slice(0, 5).map((id, i) => {
        const n = lookup.get(id)!;
        return {
          id,
          position: {
            x: col * 255,
            y: (i - (Math.min(ids.length, 5) - 1) / 2) * 120,
          },
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
          className: id === current.id ? "focus" : "",
          data: {
            label: (
              <button title={n.detail} onClick={() => select(id)}>
                <small>{n.kind}</small>
                {n.label}
              </button>
            ),
          },
        };
      }),
    );
    const visible = new Set(nodes.map((n) => n.id));
    const edges = data.edges
      .filter((e) => visible.has(e.from) && visible.has(e.to))
      .slice(0, 80)
      .map((e, i) => ({
        id: String(i),
        source: e.from,
        target: e.to,
        label: e.label,
        labelStyle: { fill: "#cedae7", fontSize: 11 },
        labelBgStyle: { fill: "#13171f" },
        style: { stroke: "#69dfc3", strokeWidth: 1.6 },
        markerEnd: { type: MarkerType.ArrowClosed, color: "#69dfc3" },
      }));
    return (
      <>
        <div className="graph kgDiagram">
          <ReactFlow
            key={current.id + ":" + radius}
            nodes={nodes}
            edges={edges}
            fitView
            fitViewOptions={{ padding: 0.13, maxZoom: 1 }}
            minZoom={0.12}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <label className="kgScope">
          Show
          <select
            value={radius}
            onChange={(e) => distance(Number(e.target.value))}
          >
            <option value={1}>Direct links</option>
            <option value={2}>Two steps</option>
          </select>
          Up to five concepts per column
        </label>
      </>
    );
  }
  function branch(reverse: boolean) {
    if (!current || !data) return;
    const depth = trace(data, current.id, reverse);
    const rows = [...depth].slice(1);
    const edges = new Map<string, string[]>();
    for (const e of data.edges) {
      const [a, b] = reverse ? [e.from, e.to] : [e.to, e.from];
      if (depth.has(a) && depth.has(b)) {
        if (!edges.has(a)) edges.set(a, []);
        edges
          .get(a)!
          .push(
            reverse
              ? e.label + " " + lookup.get(b)!.label
              : lookup.get(b)!.label +
                  " " +
                  e.label +
                  " " +
                  lookup.get(a)!.label,
          );
      }
    }
    return (
      <section>
        <h3>
          {reverse ? "Upstream" : "Downstream"} ({rows.length})
        </h3>
        {!rows.length && <p>No {reverse ? "incoming" : "outgoing"} links</p>}
        {rows.slice(0, 100).map(([id, d], i) => {
          const n = lookup.get(id)!;
          return (
            <div key={id}>
              {rows[i - 1]?.[1] !== d && (
                <small>{d === 1 ? "Direct links" : d + " steps away"}</small>
              )}
              <button onClick={() => select(id)}>
                <strong>{n.label}</strong>
                <span>{n.detail}</span>
                <small>{edges.get(id)?.join(" / ")}</small>
              </button>
            </div>
          );
        })}
        {rows.length > 100 && (
          <p>First 100 shown. Select a concept to explore further.</p>
        )}
      </section>
    );
  }
  return (
    <div className="knowledge">
      <div className="kgBar">
        <h2>
          <GitFork /> {data?.title ?? "Game design map"}
        </h2>
        {file && (
          <button
            onClick={() => {
              choose(undefined);
              select("");
              search("");
              filter("");
            }}
          >
            Return to project
          </button>
        )}
        <label>
          <FileJson /> Open graph
          <input
            aria-label="Open graph"
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                choose(f);
                select("");
                filter("");
                search("");
              }
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !input || (data && !data.nodes.length) ? (
        <section>
          <h3>Map the rules behind your game</h3>
          <p>
            Run <code>gameatlas init</code> in a trusted project folder to
            discover systems with Codex. Source context is shared with your
            configured provider. Use <code>gameatlas init --no-discovery</code>{" "}
            for offline setup.
          </p>
          <p>
            Open a generated graph above or keep the project open for live
            updates.
          </p>
        </section>
      ) : null}
      {data && data.nodes.length > 0 && (
        <>
          <p>
            {data.nodes.length} concepts / {data.edges.length} connections /{" "}
            {file ? "Opened snapshot" : "Project graph file"}
          </p>
          {!!data.stale?.length && (
            <p role="alert">
              Source changes need review / {data.stale.join(", ")}
            </p>
          )}
          <div className="kgGrid">
            <section>
              <input
                aria-label="Find concepts"
                placeholder="Find concepts"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  select("");
                }}
              />
              <select
                aria-label="Concept type"
                value={kind}
                onChange={(e) => {
                  filter(e.target.value);
                  select("");
                }}
              >
                <option value="">All types</option>
                {[...new Set(data.nodes.map((n) => n.kind))].sort().map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <div className="kgList">
                {matches.slice(0, 150).map((n) => (
                  <button
                    key={n.id}
                    aria-pressed={current?.id === n.id}
                    onClick={() => select(n.id)}
                  >
                    <small>{n.kind}</small>
                    <strong>{n.label}</strong>
                  </button>
                ))}
                {matches.length > 150 && (
                  <p>Showing 150 of {matches.length}. Refine the search.</p>
                )}
                {!matches.length && <p>No matches</p>}
              </div>
            </section>
            {current && (
              <div>
                <article>
                  <small>{current.kind}</small>
                  <h2>{current.label}</h2>
                  <p>{current.detail}</p>
                  <small>
                    {current.source}
                    {current.line ? " / line " + current.line : ""}
                  </small>
                </article>
                {diagram()}
                <div className="kgPath">
                  {branch(true)}
                  <ArrowRight />
                  {branch(false)}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
