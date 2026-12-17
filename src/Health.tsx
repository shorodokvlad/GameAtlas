import { useMemo, useState, type ComponentType } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  MarkerType,
} from "@xyflow/react";
import {
  Boxes,
  Users,
  GitBranch,
  FileQuestion,
  Unlink,
  ArrowUpRight,
} from "lucide-react";
import { analyze } from "./analysis.ts";
import type { Asset, Index } from "./indexer.ts";
import "./health.css";
const count = (n: number, unit: string) =>
  n + " " + unit + (n === 1 ? "" : "s");
const name = (p: string) => p.split("/").pop()!;
type Report = ReturnType<typeof analyze>;
function Progression({
  report: r,
  open,
}: {
  report: Report;
  open: (p: string) => void;
}) {
  const counts = new Map<number, number>();
  const nodes = r.upgrades.map((a) => {
    const level = r.levels.get(a.path) ?? -1;
    const row = counts.get(level) ?? 0;
    counts.set(level, row + 1);
    return {
      id: a.path,
      position: { x: level * 270, y: row * 110 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: level === 0 ? "focus" : "upstream",
      data: {
        label: (
          <button title={a.path} onClick={() => open(a.path)}>
            <small>
              {level < 0 ? "Cycle or blocked" : r.entries.get(a.path)?.group}
            </small>
            <span>{name(a.path)}</span>
          </button>
        ),
      },
    };
  });
  const edges = [...r.parents].flatMap(([target, refs], i) =>
    refs.map((source, j) => ({
      source,
      target,
      id: i + "-" + j,
      style: { stroke: "#69e4c3", strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#69e4c3" },
    })),
  );
  return (
    <>
      <p>
        Arrows point from a prerequisite to the upgrade that requires it. Only
        explicit fields between recognized abilities and upgrades appear here.
      </p>
      {r.levels.size < nodes.length && (
        <p role="alert">Some requirements form a cycle or depend on one.</p>
      )}
      {nodes.length > 0 && (
        <div className="graph">
          <ReactFlow
            key={JSON.stringify(nodes.map((n) => [n.id, n.position]))}
            nodes={nodes}
            edges={edges}
            fitView
            fitViewOptions={{ maxZoom: 1.2, padding: 0.3 }}
            minZoom={0.02}
            colorMode="dark"
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            nodesFocusable={false}
            deleteKeyCode={null}
          >
            <Background gap={20} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      )}
      {!edges.length && <p>No explicit prerequisite links found.</p>}
    </>
  );
}
export function Health({
  index,
  open,
  Preview,
}: {
  index: Index;
  open: (p: string) => void;
  Preview: ComponentType<{ a: Asset }>;
}) {
  const r = useMemo(() => analyze(index), [index]);
  const [tab, T] = useState(0),
    [selected, A] = useState(""),
    [limit, M] = useState(60);
  const actor = r.actors.find((a) => a.path === selected) ?? r.actors[0];
  const tabs = [
    "Systems",
    "Characters & enemies",
    "Progression",
    "Unresolved",
    "Possibly unused",
  ];
  const values = [
    r.systems.length,
    r.actors.length,
    r.upgrades.length,
    r.unresolved.length,
    r.unused.length,
  ];
  function link(path: string) {
    return (
      <button
        key={path}
        className="assetLink"
        title={path}
        onClick={() => open(path)}
      >
        {name(path)}
        <ArrowUpRight />
      </button>
    );
  }
  function row(a: Asset, detail: string, related: string[] = []) {
    return (
      <div className="finding" key={a.path}>
        <Preview a={r.entries.get(a.path)?.image ?? a} />
        <div>
          {link(a.path)}
          <small>{a.path}</small>
          <p>{detail}</p>
          <div className="related">
            {related.slice(0, 10).map(link)}
            {related.length > 10 && (
              <small>+{related.length - 10} more in dependencies</small>
            )}
          </div>
        </div>
      </div>
    );
  }
  const relationships =
    tab === 1 && actor
      ? r.actors
          .filter((a) => a !== actor)

          .map((a) => {
            const shared = r.scenes
              .filter((s) => s.members.has(actor.path) && s.members.has(a.path))
              .map((s) => s.scene.path);
            const scripts = a.uses.filter(
              (p) =>
                actor.uses.includes(p) &&
                index.assets.get(p)?.kind === "Scripts",
            );
            const direct =
              actor.uses.includes(a.path) || actor.usedBy.includes(a.path);
            if (!shared.length && !scripts.length && !direct) return null;
            return row(
              a,
              [
                r.entries.get(a.path)!.group,
                direct ? "Direct reference" : "",
                shared.length ? count(shared.length, "shared scene") : "",
                scripts.length ? count(scripts.length, "shared script") : "",
              ]
                .filter(Boolean)
                .join(" · "),
              [...shared, ...scripts],
            );
          })
          .filter(Boolean)
      : [];
  return (
    <div className="health">
      <p>
        {index.assets.size} assets · {r.scenes.length} scenes ·{" "}
        {index.warnings.length} scan warnings
      </p>
      <div className="healthTabs">
        {tabs.map((t, i) => {
          const Icon = [Boxes, Users, GitBranch, FileQuestion, Unlink][i];
          return (
            <button
              key={t}
              aria-pressed={tab === i}
              onClick={() => {
                T(i);
                M(60);
              }}
            >
              <Icon />
              <b>{values[i]}</b>
              <span>{t}</span>
            </button>
          );
        })}
      </div>
      <h2>{tabs[tab]}</h2>
      {tab === 0 && (
        <>
          <p>
            Inferred from names and folders. Select an asset to inspect its
            dependencies.
          </p>
          {r.systems
            .slice(0, limit)
            .map((a) =>
              row(
                a,
                r.entries.get(a.path)!.reason +
                  " · " +
                  count(a.usedBy.length, "direct user") +
                  " · " +
                  count(
                    r.scenes.filter((s) => s.members.has(a.path)).length,
                    "scene",
                  ),
                a.usedBy,
              ),
            )}
        </>
      )}
      {tab === 1 && actor && (
        <>
          <p>
            Choose a prefab to find other characters and enemies with shared
            scenes, scripts or direct references. Shared assets do not establish
            combat behavior.
          </p>
          <select
            aria-label="Character or enemy"
            value={actor.path}
            onChange={(e) => {
              A(e.target.value);
              M(60);
            }}
          >
            {r.actors.map((a) => (
              <option key={a.path}>{a.path}</option>
            ))}
          </select>
          {row(
            actor,
            r.entries.get(actor.path)!.group +
              " · " +
              r.entries.get(actor.path)!.reason,
          )}
          <h3>Related prefabs</h3>
          {relationships.length ? (
            relationships.slice(0, limit)
          ) : (
            <p>No related prefabs found in this scan.</p>
          )}
        </>
      )}
      {tab === 2 && <Progression report={r} open={open} />}
      {tab === 3 && (
        <>
          <p>
            Missing file candidates have matching metadata without a file. Other
            GUIDs may refer to packages or duplicate IDs.
          </p>
          {r.unresolved.slice(0, limit).map(({ asset, id, missing }) => (
            <div key={id + asset.path}>
              {row(
                asset,
                (missing
                  ? "Possible missing file · " + missing.join(", ")
                  : "Unknown target") +
                  " · " +
                  id,
              )}
            </div>
          ))}
        </>
      )}
      {tab === 4 && (
        <>
          <p>
            No incoming references were found in supported files. Check runtime
            loads and Addressables before removing anything.
          </p>
          {r.unused
            .slice(0, limit)
            .map((a) => row(a, a.kind + " · No indexed users"))}
        </>
      )}
      {!values[tab] && tab !== 2 && <p>No matching assets in this scan.</p>}
      {tab !== 2 &&
        (tab === 1 ? relationships.length : values[tab]) > limit && (
          <button className="outline" onClick={() => M(limit + 60)}>
            Load more
          </button>
        )}
    </div>
  );
}
