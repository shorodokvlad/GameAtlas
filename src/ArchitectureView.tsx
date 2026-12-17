import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
} from "@xyflow/react";
import {
  ArrowUpRight,
  Boxes,
  FileCode,
  Layers,
  Search,
  Waypoints,
} from "lucide-react";
import {
  architecture,
  clusters,
  impact,
  inspectScripts,
  type Scripts,
} from "./architecture.ts";
import type { Asset } from "./indexer.ts";
import { neighborhood } from "./graph.ts";
import "./architecture.css";
const name = (path: string) => path.split("/").pop()!;
const lanes = [
  ["Locations", "Scenes", "Upgrades"],
  ["Prefabs", "Enemies", "Weapons", "Unclassified", "Abilities"],
  ["Characters", "Items", "Materials", "Other"],
  ["Systems", "Scripts", "Images", "Audio", "Models"],
];
const plural = (n: number, s: string) => n + " " + s + (n === 1 ? "" : "s");
function arrow(source: string, target: string, guess: boolean, count?: number) {
  const color = guess ? "#f2b673" : "#69dfc3";
  return {
    source,
    target,
    id: JSON.stringify([source, target, guess]),
    style: {
      stroke: color,
      strokeWidth: 1.6,
      strokeDasharray: guess ? "6 5" : undefined,
    },
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 17, height: 17 },
    label: count,
    labelStyle: { fill: color, fontWeight: 600 },
    labelBgStyle: { fill: "#191f2a" },
    labelBgBorderRadius: 5,
  };
}
export function ArchitectureView({
  assets,
  open,
  initial,
}: {
  assets: Map<string, Asset>;
  open: (p: string) => void;
  initial: string;
}) {
  const [scripts, S] = useState<{
    assets: Map<string, Asset>;
    data: Scripts;
  }>();
  const [hints, H] = useState(true),
    [gameplay, G] = useState(true),
    [group, C] = useState(""),
    [path, P] = useState(initial),
    [query, Q] = useState(""),
    [mode, M] = useState("Impact"),
    [limit, L] = useState(50);
  useEffect(() => {
    if (!hints || scripts?.assets === assets) return;
    const controller = new AbortController();
    inspectScripts(assets, controller.signal).then((data) => {
      if (!controller.signal.aborted) S({ assets, data });
    });
    return () => controller.abort();
  }, [assets, hints, scripts]);
  const result = hints && scripts?.assets === assets ? scripts.data : undefined;
  const model = useMemo(() => architecture(assets, result), [assets, result]);
  const overview = useMemo(() => clusters(model, gameplay), [model, gameplay]);
  const selected = model.graph.get(path);
  const routes = useMemo(() => impact(model, path), [model, path]);
  const local = selected ? neighborhood(model.graph, selected, 2, 6) : null;
  const columns = lanes
    .map((l) => l.filter((g) => overview.groups.has(g)))
    .filter((c) => c.length);
  const active = overview.groups.has(group) ? group : "";
  function focus(p: string) {
    P(p);
    Q("");
    L(50);
    M("Impact");
  }
  function browse(g = "") {
    focus("");
    C(g);
  }
  function node(
    id: string,
    title: string,
    info: string,
    x: number,
    y: number,
    highlight: boolean,
    action: () => void,
  ) {
    return {
      id,
      position: { x, y },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: highlight ? "focus" : "upstream",
      data: {
        label: (
          <button title={id} onClick={action}>
            <small>{info}</small>
            <span>{title}</span>
          </button>
        ),
      },
    };
  }
  const nodes = local
    ? local.points.map(({ asset, x, y }) =>
        node(
          asset.path,
          name(asset.path),
          asset.kind,
          x,
          y,
          asset.path === path,
          () => focus(asset.path),
        ),
      )
    : columns.flatMap((column, i) =>
        column.map((g, j) => {
          const inside = overview.pairs.find(
            (e) => e.source === g && e.target === g,
          );
          return node(
            g,
            g,
            plural(overview.groups.get(g)!.length, "file") +
              (inside ? ", " + inside.count + " internal" : ""),
            i * 258,
            (j - (column.length - 1) / 2) * 121,
            g === active,
            () => browse(g),
          );
        }),
      );
  const lines = local
    ? local.edges.map((e) =>
        arrow(
          e.source,
          e.target,
          !!model.inferred.get(e.source)?.has(e.target),
        ),
      )
    : overview.pairs
        .filter((e) => e.source !== e.target)
        .flatMap((e) => {
          const list = [];
          if (e.count > e.guesses)
            list.push(arrow(e.source, e.target, false, e.count - e.guesses));
          if (e.guesses)
            list.push({
              ...arrow(e.source, e.target, true, e.guesses),
              type: "smoothstep",
            });
          return list;
        });
  const term = query.trim().toLowerCase();
  const relationships =
    !selected && mode === "Links"
      ? model.edges.filter(
          (e) =>
            (!active ||
              overview.categories.get(e.source) === active ||
              overview.categories.get(e.target) === active) &&
            term
              .split(/\s+/)
              .every((word) =>
                [
                  e.source,
                  e.target,
                  e.symbol,
                  overview.categories.get(e.source),
                  overview.categories.get(e.target),
                ].some((value) => value?.toLowerCase().includes(word)),
              ),
        )
      : null;
  const source = selected
    ? mode === "Impact"
      ? [...routes.keys()]
      : selected.uses
    : active
      ? overview.groups.get(active)!
      : [...assets.keys()];
  const shown = source.filter(
    (p) =>
      !term ||
      p.toLowerCase().includes(term) ||
      overview.categories.get(p)?.toLowerCase().includes(term) ||
      model.inferred.get(path)?.get(p)?.toLowerCase().includes(term),
  );
  const guesses = model.edges.filter((e) => e.symbol).length;
  function evidence(p: string) {
    if (!selected)
      return overview.categories.get(p) + " / " + model.graph.get(p)!.kind;
    if (mode === "References") {
      const symbol = model.inferred.get(path)?.get(p);
      return symbol ? "Inferred C# type " + symbol : "Unity reference";
    }
    const r = routes.get(p)!;
    const symbol = model.inferred.get(p)?.get(r.via);
    return (
      (r.inferred ? "Inferred" : "Unity") +
      (symbol ? " (" + symbol + ")" : "") +
      (r.depth === 1
        ? " / Direct"
        : " / " + r.depth + " steps via " + name(r.via))
    );
  }
  return (
    <div className="architecture">
      <div className="archTools">
        <button
          aria-pressed={!selected && gameplay}
          onClick={() => {
            G(true);
            browse();
          }}
        >
          <Waypoints />
          Gameplay
        </button>
        <button
          aria-pressed={!selected && !gameplay}
          onClick={() => {
            G(false);
            browse();
          }}
        >
          <Layers />
          Asset types
        </button>
        <label>
          <input
            type="checkbox"
            checked={hints}
            onChange={(e) => H(e.target.checked)}
          />
          Infer C# links
        </label>
      </div>
      <div className="archLayout">
        <div>
          <div className="archLegend">
            <small>{assets.size} assets</small>
            <small>{model.edges.length - guesses} Unity links</small>
            {hints && (
              <small>
                {result ? plural(guesses, "inferred link") : "Reading scripts…"}
              </small>
            )}
          </div>
          <div className="graph">
            <ReactFlow
              key={JSON.stringify([gameplay, path, nodes.map((n) => n.id)])}
              nodes={nodes}
              edges={lines}
              fitView
              fitViewOptions={{ padding: 0.22, maxZoom: 1.2 }}
              minZoom={0.08}
              colorMode="dark"
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              nodesFocusable={false}
              edgesFocusable={false}
              deleteKeyCode={null}
            >
              <Background gap={20} color="#414956" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <p>
            {selected
              ? "Arrows point to dependencies. The graph shows up to two steps. The impact list follows all indexed steps."
              : "Select a group to browse its files. Arrows point to dependencies. Numbers count links between groups."}
          </p>
          {local?.truncated && (
            <p>
              Showing up to six files per column. Use the lists for all matches.
            </p>
          )}
          {result && result.skipped.length > 0 && (
            <details>
              <summary>{result.skipped.length} scripts skipped</summary>
              {result.skipped.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </details>
          )}
        </div>
        <div className="archPanel" key={path}>
          {selected ? (
            <>
              <button className="archBack" onClick={() => browse(active)}>
                Back to {active || "all assets"}
              </button>
              <h2>{name(path)}</h2>
              <p>{path}</p>
              <button className="archOpen" onClick={() => open(path)}>
                Open in library <ArrowUpRight />
              </button>
              <div className="archTools">
                {["Impact", "References"].map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    onClick={() => {
                      M(m);
                      Q("");
                      L(50);
                    }}
                  >
                    {m} ({m === "Impact" ? routes.size : selected.uses.length})
                  </button>
                ))}
              </div>
              {mode === "Impact" && (
                <p>
                  Potential dependents, including{" "}
                  {
                    [...routes.keys()].filter(
                      (p) => assets.get(p)?.kind === "Scenes",
                    ).length
                  }{" "}
                  scenes. Each row shows the next step on a shortest path.
                </p>
              )}
            </>
          ) : (
            <div className="archTools">
              <h3>
                {active || "All assets"} ({source.length})
              </h3>
              {active && <button onClick={() => browse()}>Clear group</button>}
              <button
                aria-pressed={mode === "Links"}
                onClick={() => {
                  M(mode === "Links" ? "Impact" : "Links");
                  L(50);
                }}
              >
                Links
              </button>
            </div>
          )}
          <div className="search">
            <Search />
            <input
              type="search"
              aria-label="Search relationships"
              placeholder="Search paths or categories…"
              value={query}
              onChange={(e) => {
                Q(e.target.value);
                L(50);
              }}
            />
          </div>
          {relationships ? (
            <>
              <p>{plural(relationships.length, "matching link")}</p>
              {relationships.slice(0, limit).map((edge) => (
                <div
                  className="archPair"
                  key={JSON.stringify([edge.source, edge.target])}
                >
                  <small>
                    {edge.symbol
                      ? "Inferred C# type " + edge.symbol
                      : "Unity reference"}
                  </small>
                  <button
                    title={edge.source}
                    onClick={() => focus(edge.source)}
                  >
                    {name(edge.source)}
                  </button>
                  <button
                    title={edge.target}
                    onClick={() => focus(edge.target)}
                  >
                    → {name(edge.target)}
                  </button>
                </div>
              ))}
              {relationships.length > limit && (
                <button onClick={() => L(limit + 50)}>Load more</button>
              )}
            </>
          ) : (
            <>
              {!shown.length && <p>No matching files.</p>}
              {shown.slice(0, limit).map((p) => {
                const Icon =
                  assets.get(p)?.kind === "Scripts" ? FileCode : Boxes;
                return (
                  <button
                    key={p}
                    title={p}
                    className="archRow"
                    onClick={() => focus(p)}
                  >
                    <Icon />
                    <span>
                      {name(p)}
                      <small>{evidence(p)}</small>
                    </span>
                    <ArrowUpRight />
                  </button>
                );
              })}
              {shown.length > limit && (
                <button onClick={() => L(limit + 50)}>Load more</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
