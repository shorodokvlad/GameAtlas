import { useMemo, useState, type ComponentType } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  MarkerType,
} from "@xyflow/react";
import { ArrowUpRight, MapPin, Network } from "lucide-react";
import type { Asset } from "./indexer.ts";
import { inventory, scenesIn } from "./world.ts";
import { catalog, groups, identify } from "./content.ts";
import "./world.css";
const name = (path: string) => path.split("/").pop()!;
export function WorldView({
  assets,
  path,
  setPath,
  open,
  Preview,
}: {
  assets: Map<string, Asset>;
  path: string;
  setPath: (path: string) => void;
  open: (path: string) => void;
  Preview: ComponentType<{ a: Asset }>;
}) {
  const scenes = useMemo(() => scenesIn(assets), [assets]);

  const selected = scenes.find((s) => s.scene.path === path) ?? scenes[0];
  const files = useMemo(
    () => (selected ? inventory(selected.scene, assets) : []),
    [selected, assets],
  );
  const entries = useMemo(
    () => catalog(new Map(files.map(({ asset }) => [asset.path, asset]))),
    [files],
  );
  const rows = files.map(({ asset, via }) => ({
    asset,
    via,
    group: entries.get(asset.path)?.group ?? identify(asset, assets).group,
  }));
  const content = rows.filter(
    (r) => entries.has(r.asset.path) && r.asset.kind !== "Scripts",
  );
  const [group, G] = useState("Content"),
    [search, S] = useState(""),
    [limit, L] = useState(48);
  function choose(p: string) {
    setPath(p);
    G("Content");
    S("");
    L(48);
  }
  if (!selected) return <p>No Unity scenes found under Assets.</p>;
  const { scene } = selected;
  const columns = Math.max(2, Math.ceil(Math.sqrt(scenes.length)));
  const nodes = scenes.map(({ scene: s }, i) => ({
    id: s.path,
    position: {
      x: (i % columns) * 290,
      y: Math.floor(i / columns) * 145 + (i % 2) * 45,
    },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    className: s === scene ? "focus" : "upstream",
    data: {
      label: (
        <button title={s.path} onClick={() => choose(s.path)}>
          <small>
            <MapPin />
            {s === scene ? "Selected" : "Scene"}
          </small>
          <span>{name(s.path).slice(0, -6)}</span>
        </button>
      ),
    },
  }));
  const edges = scenes.flatMap(({ scene: s, targets }, i) =>
    targets.map((target, j) => ({
      id: i + "-" + j,
      source: s.path,
      target,
      style: { stroke: "#69e4c3", strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#69e4c3" },
    })),
  );
  const visible = (group === "All files" ? rows : content).filter(
    (r) =>
      (group === "All files" || group === "Content" || group === r.group) &&
      r.asset.path.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="world">
      <div>
        <div className="worldHead">
          <select
            aria-label="Select scene"
            value={scene.path}
            onChange={(e) => choose(e.target.value)}
          >
            {scenes.map(({ scene: s }) => (
              <option key={s.path}>{s.path}</option>
            ))}
          </select>
          <small>
            {scenes.length} scenes · {edges.length}{" "}
            {edges.length === 1 ? "link" : "links"}
          </small>
        </div>
        <div className="graph">
          <ReactFlow
            key={JSON.stringify(nodes.map((n) => n.id))}
            nodes={nodes}
            edges={edges}
            fitView
            fitViewOptions={{ maxZoom: 1.35, padding: 0.24 }}
            minZoom={0.02}
            colorMode="dark"
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            nodesFocusable={false}
            deleteKeyCode={null}
          >
            <Background color="#465061" gap={21} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <p>
          Arrows show direct scene references. Map positions are automatic.
          Travel routes and runtime loads are unknown.
        </p>
      </div>
      <div className="inventory" key={scene.path}>
        <h2>{name(scene.path)}</h2>
        <p>{scene.path}</p>
        <button className="outline" onClick={() => open(scene.path)}>
          <Network />
          Scene dependencies
        </button>
        <label>Scene inventory</label>
        <div className="filters">
          {["Content", "All files", ...groups].map((g) => {
            const count =
              g === "All files"
                ? rows.length
                : g === "Content"
                  ? content.length
                  : content.filter((r) => r.group === g).length;
            return count || group === g ? (
              <button
                key={g}
                aria-pressed={group === g}
                onClick={() => {
                  G(g);
                  L(48);
                }}
              >
                {g} {count}
              </button>
            ) : null;
          })}
        </div>
        <input
          className="search"
          aria-label="Search inventory"
          type="search"
          placeholder="Search inventory…"
          value={search}
          onChange={(e) => {
            S(e.target.value);
            L(48);
          }}
        />
        {visible.slice(0, limit).map(({ asset, via, group }) => (
          <button
            className="stock"
            key={asset.path}
            title={asset.path + " via " + via}
            onClick={() => open(asset.path)}
          >
            <Preview a={entries.get(asset.path)?.image ?? asset} />
            <span>
              {name(asset.path)}
              <small>
                {group} · {via === scene.path ? "Direct" : "via " + name(via)}
              </small>
            </span>
            <ArrowUpRight />
          </button>
        ))}
        {!visible.length && <p>No matching references.</p>}
        {visible.length > limit && (
          <button onClick={() => L(limit + 48)}>Load more</button>
        )}
      </div>
    </div>
  );
}
