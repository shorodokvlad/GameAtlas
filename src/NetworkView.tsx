import { useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./network.css";
import { neighborhood } from "./graph.ts";
import type { Asset } from "./indexer.ts";
import { ArrowRight } from "lucide-react";

export function Graph({
  assets,
  root,
  follow,
}: {
  assets: Map<string, Asset>;
  root: Asset;
  follow: (path: string) => void;
}) {
  const [depth, setDepth] = useState(2);
  const { points, edges, truncated } = neighborhood(assets, root, depth);
  const nodes = points.map(({ asset, level, x, y }) => ({
    id: asset.path,
    position: { x, y },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    className: level === 0 ? "focus" : level < 0 ? "upstream" : "downstream",
    data: {
      label: (
        <button title={asset.path} onClick={() => follow(asset.path)}>
          <small>
            {level === 0 ? "Selected · " : ""}
            {asset.kind}
          </small>
          <span>{asset.path.split("/").pop()}</span>
        </button>
      ),
    },
  }));
  const lines = edges.map(({ source, target }, i) => {
    const color =
      source === root.path || target === root.path ? "#68dbbd" : "#9995e7";
    return {
      source,
      target,
      id: String(i),
      style: { stroke: color, strokeWidth: 1.7 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 17, height: 17 },
    };
  });
  return (
    <>
      <div className="graphBar">
        <div className="toggle">
          {[1, 2].map((n) => (
            <button
              key={n}
              aria-pressed={depth === n}
              onClick={() => setDepth(n)}
            >
              {n === 1 ? "Direct" : "2 levels"}
            </button>
          ))}
        </div>
        <small>
          {points.length} assets · {edges.length} links
        </small>
      </div>
      {truncated && (
        <p>
          Showing up to 12 assets per column. See the inspector for all direct
          links.
        </p>
      )}
      {!edges.length && <p>No indexed references for this asset.</p>}
      <div className="graph">
        <ReactFlow
          key={JSON.stringify([root.path, depth, nodes.map((n) => n.id)])}
          nodes={nodes}
          edges={lines}
          fitView
          fitViewOptions={{ padding: 0.32, maxZoom: 1.25 }}
          minZoom={0.12}
          maxZoom={2.5}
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
      <small className="direction">
        Used by <ArrowRight /> Selected asset <ArrowRight /> References
      </small>
    </>
  );
}
