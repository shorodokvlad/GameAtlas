import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  ArrowRight,
  Expand,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Asset } from "./indexer.ts";
import { ConditionTree, EvidenceList } from "./KnowledgeDetails.tsx";
import {
  buildProgressionGraph,
  type ConfidenceFilter,
  type EdgeFilter,
  type GraphEdge,
  type GraphNode,
} from "./knowledge/graph.ts";
import type { Entity, GameKnowledge } from "./knowledge/schema.ts";

const viewWidth = 920;
const viewHeight = 520;
const nodeWidth = 196;
const nodeHeight = 76;

function clip(text: string, max = 26) {
  return text.length > max ? text.slice(0, max - 3) + "..." : text;
}

function edgeGeometry(
  edge: GraphEdge,
  nodes: Map<string, GraphNode>,
): { path: string; mx: number; my: number } {
  const from = nodes.get(edge.from)!;
  const to = nodes.get(edge.to)!;
  if (edge.from === edge.to) {
    const spread = 46 + edge.lane * 26;
    const sx = from.x + 28;
    const sy = from.y - nodeHeight / 2;
    const ex = from.x - 28;
    const ey = sy;
    const cy = sy - spread * 1.45;
    return {
      path: `M ${sx} ${sy} C ${sx + spread} ${cy}, ${ex - spread} ${cy}, ${ex} ${ey}`,
      mx: from.x,
      my: sy - spread * 0.98,
    };
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const halfW = nodeWidth / 2 + 8;
  const halfH = nodeHeight / 2 + 8;
  const edgePad = Math.min(
    Math.abs(ux) > 0.001 ? halfW / Math.abs(ux) : Infinity,
    Math.abs(uy) > 0.001 ? halfH / Math.abs(uy) : Infinity,
  );
  const clampedPad = Math.min(edgePad, dist * 0.42);
  const sx = from.x + ux * clampedPad;
  const sy = from.y + uy * clampedPad;
  const ex = to.x - ux * clampedPad;
  const ey = to.y - uy * clampedPad;

  // Keep opposite-direction edges separated on opposite sides of the chord.
  const canonicalSign = edge.from <= edge.to ? 1 : -1;
  const nx = -uy * canonicalSign;
  const ny = ux * canonicalSign;
  const offset = (edge.lane - (edge.totalLanes - 1) / 2) * 58;
  const cx = (sx + ex) / 2 + nx * offset;
  const cy = (sy + ey) / 2 + ny * offset;
  const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
  const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
  return {
    path: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    mx,
    my,
  };
}

export function ProgressionGraph({
  data,
  selectedId,
  onSelect,
  assets,
  open,
}: {
  data: GameKnowledge;
  selectedId: string;
  onSelect: (id: string) => void;
  assets?: Map<string, Asset>;
  open: (path: string) => void;
}) {
  const [depth, setDepth] = useState(1);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [edgeFilter, setEdgeFilter] = useState<EdgeFilter>("all");
  const [systemId, setSystemId] = useState("");
  const [confidence, setConfidence] = useState<ConfidenceFilter>("all");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedEdgeId, setSelectedEdgeId] = useState("");
  const dragRef = useRef<{
    x: number;
    y: number;
    ox: number;
    oy: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const entityMap = useMemo(
    () => new Map<string, Entity>(data.entities.map((e) => [e.id, e])),
    [data.entities],
  );
  const systemMap = useMemo(
    () => new Map(data.systems.map((s) => [s.id, s])),
    [data.systems],
  );
  const expandedSet = useMemo(() => new Set(expandedIds), [expandedIds]);

  const graph = useMemo(
    () =>
      buildProgressionGraph(data, {
        focusId: selectedId,
        depth,
        expandedIds: expandedSet,
        showAll,
        edgeFilter,
        systemId,
        confidence,
      }),
    [
      data,
      selectedId,
      depth,
      expandedSet,
      showAll,
      edgeFilter,
      systemId,
      confidence,
    ],
  );

  const nodeMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.entity.id, n])),
    [graph.nodes],
  );
  const isolatedSet = useMemo(
    () => new Set(graph.isolatedIds),
    [graph.isolatedIds],
  );
  const selectedEntity = entityMap.get(graph.focusId);
  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId);

  function selectEntity(id: string) {
    setSelectedEdgeId("");
    onSelect(id);
  }

  function expandNode(id: string) {
    setExpandedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function fitView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function resetView() {
    setDepth(1);
    setExpandedIds([]);
    setShowAll(false);
    setEdgeFilter("all");
    setSystemId("");
    setConfidence("all");
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedEdgeId("");
  }

  function adjustZoom(delta: number) {
    setZoom((z) => Number(Math.max(0.4, Math.min(2.2, z + delta)).toFixed(2)));
  }

  function focusNodeByOffset(currentId: string, step: number) {
    const idx = graph.nodes.findIndex((n) => n.entity.id === currentId);
    if (idx < 0 || !graph.nodes.length) return;
    const next =
      graph.nodes[(idx + step + graph.nodes.length) % graph.nodes.length];
    const target = svgRef.current?.querySelector<SVGGElement>(
      `[data-graph-node="${CSS.escape(next.entity.id)}"]`,
    );
    target?.focus();
  }

  function onCanvasKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      adjustZoom(0.2);
    } else if (e.key === "-") {
      e.preventDefault();
      adjustZoom(-0.2);
    } else if (e.key === "0") {
      e.preventDefault();
      resetView();
    }
  }

  function onNodeKeyDown(e: KeyboardEvent<SVGGElement>, node: GraphNode) {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      focusNodeByOffset(node.entity.id, 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      focusNodeByOffset(node.entity.id, -1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectEntity(node.entity.id);
    } else if ((e.key === "e" || e.key === "E") && node.hasHiddenNeighbors) {
      e.preventDefault();
      expandNode(node.entity.id);
    }
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if ((e.target as Element).closest("[data-graph-interactive='true']"))
      return;
    dragRef.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.ox + (e.clientX - dragRef.current.x),
      y: dragRef.current.oy + (e.clientY - dragRef.current.y),
    });
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  const relEdges = graph.edges.filter((e) => e.kind === "relationship");
  const condEdges = graph.edges.filter((e) => e.kind === "condition");

  // Auto-center/scale the default camera when nodes exceed the base viewport height or width.
  const autoCamera = useMemo(() => {
    if (!graph.nodes.length) return { scale: 1, tx: 0, ty: 0 };
    const minX = Math.min(...graph.nodes.map((n) => n.x)) - nodeWidth / 2 - 44;
    const maxX = Math.max(...graph.nodes.map((n) => n.x)) + nodeWidth / 2 + 44;
    const minY = Math.min(...graph.nodes.map((n) => n.y)) - nodeHeight / 2 - 44;
    const maxY = Math.max(...graph.nodes.map((n) => n.y)) + nodeHeight / 2 + 44;
    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const scale = Math.min(1, Math.min(viewWidth / spanX, viewHeight / spanY));
    return {
      scale,
      tx: -((minX + maxX) / 2) * scale,
      ty: -((minY + maxY) / 2) * scale,
    };
  }, [graph.nodes]);
  const effectiveScale = autoCamera.scale * zoom;
  const effectiveX = viewWidth / 2 + autoCamera.tx * zoom + pan.x;
  const effectiveY = viewHeight / 2 + autoCamera.ty * zoom + pan.y;

  return (
    <div className="kbGraphView">
      <div className="kbGraphControls">
        <label className="kbControl">
          <span>Entity</span>
          <select
            aria-label="Focused entity"
            value={graph.focusId}
            onChange={(e) => selectEntity(e.target.value)}
          >
            {data.entities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.name}
                {isolatedSet.has(entity.id) ? " (isolated)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="kbControl">
          <span>Links</span>
          <select
            aria-label="Link type"
            value={edgeFilter}
            onChange={(e) => setEdgeFilter(e.target.value as EdgeFilter)}
          >
            <option value="all">All links</option>
            <option value="relationships">Relationships only</option>
            <option value="conditions">Conditions only</option>
          </select>
        </label>
        <label className="kbControl">
          <span>System</span>
          <select
            aria-label="Graph system filter"
            value={systemId}
            onChange={(e) => setSystemId(e.target.value)}
          >
            <option value="">All systems</option>
            {data.systems.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="kbControl">
          <span>Evidence</span>
          <select
            aria-label="Evidence confidence"
            value={confidence}
            onChange={(e) => setConfidence(e.target.value as ConfidenceFilter)}
          >
            <option value="all">All evidence</option>
            <option value="observed">Observed only</option>
            <option value="inferred">Inferred only</option>
          </select>
        </label>
        <div className="kbGraphButtons">
          <button
            type="button"
            disabled={!graph.hasMore && !showAll}
            onClick={() => setDepth((d) => d + 1)}
          >
            <Expand size={15} />
            Expand (+1)
          </button>
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            All entities ({graph.totalEntities})
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => adjustZoom(-0.2)}
          >
            <ZoomOut size={15} />
          </button>
          <span className="kbZoomReadout">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => adjustZoom(0.2)}
          >
            <ZoomIn size={15} />
          </button>
          <button type="button" aria-label="Fit graph" onClick={fitView}>
            <Maximize2 size={15} />
            Fit
          </button>
          <button type="button" onClick={resetView}>
            <RotateCcw size={15} />
            Reset
          </button>
        </div>
      </div>

      <div className="kbGraphBody">
        <section className="kbGraphStage" aria-label="Progression graph">
          <div className="kbLegend">
            <span className="kbLegendItem">
              <i className="kbLineRel" aria-hidden="true" /> Directed
              relationship ({relEdges.length})
            </span>
            <span className="kbLegendItem">
              <i className="kbLineCond" aria-hidden="true" /> Condition
              reference ({condEdges.length})
            </span>
            <span className="kbLegendMeta">
              Showing {graph.nodes.length} of {graph.totalEntities} entities,{" "}
              {graph.isolatedIds.length} isolated
            </span>
          </div>

          <svg
            ref={svgRef}
            className="kbGraphSvg"
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            role="region"
            aria-label="Progression graph canvas"
            onKeyDown={onCanvasKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            <defs>
              <marker
                id="kb-arrow-rel"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#69e4c3" />
              </marker>
              <marker
                id="kb-arrow-cond"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b9acff" />
              </marker>
            </defs>

            <g
              transform={`translate(${effectiveX}, ${effectiveY}) scale(${effectiveScale})`}
            >
              {graph.edges.map((edge) => {
                const { path, mx, my } = edgeGeometry(edge, nodeMap);
                const isSelected = selectedEdgeId === edge.id;
                const isCondition = edge.kind === "condition";
                const pillLabel =
                  clip(edge.label, 24) +
                  (edge.confidence === "inferred" ? " (inferred)" : "");
                const pillWidth = Math.max(88, pillLabel.length * 6.5 + 16);
                return (
                  <g key={edge.id} className="kbSvgEdgeGroup">
                    <path
                      d={path}
                      fill="none"
                      stroke={isCondition ? "#b9acff" : "#69e4c3"}
                      strokeWidth={isSelected ? 2.8 : 1.9}
                      strokeDasharray={isCondition ? "6 4" : undefined}
                      markerEnd={
                        isCondition
                          ? "url(#kb-arrow-cond)"
                          : "url(#kb-arrow-rel)"
                      }
                    />
                    <g
                      data-graph-interactive="true"
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${isCondition ? "Condition reference" : "Directed relationship"}: ${entityMap.get(edge.from)?.name ?? edge.from} to ${entityMap.get(edge.to)?.name ?? edge.to}, ${edge.label}, ${edge.confidence}`}
                      className={
                        isSelected
                          ? "kbSvgEdgePill isSelected"
                          : "kbSvgEdgePill"
                      }
                      onClick={() => setSelectedEdgeId(edge.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedEdgeId(edge.id);
                        }
                      }}
                    >
                      <title>
                        {`${edge.label} (${edge.confidence})${edge.cycle ? " - cycle" : ""}`}
                      </title>
                      <rect
                        x={mx - pillWidth / 2}
                        y={my - 12}
                        width={pillWidth}
                        height={24}
                        rx={12}
                        fill={isSelected ? "#262d3d" : "#12161f"}
                        stroke={
                          isSelected
                            ? "#ffffff"
                            : isCondition
                              ? "#7e6fd1"
                              : "#2c6d5f"
                        }
                      />
                      <text
                        x={mx}
                        y={my + 4}
                        textAnchor="middle"
                        fill={isCondition ? "#dad2ff" : "#9cf0d8"}
                        fontSize="11"
                      >
                        {pillLabel}
                      </text>
                    </g>
                  </g>
                );
              })}

              {graph.nodes.map((node) => {
                const isFocus = node.entity.id === graph.focusId;
                const badge = node.isolated
                  ? "Isolated"
                  : isFocus
                    ? "Focus"
                    : node.hasHiddenNeighbors
                      ? `+${node.hiddenNeighborCount} neighbors`
                      : `Hop ${node.hop}`;
                return (
                  <g
                    key={node.entity.id}
                    data-graph-interactive="true"
                    data-graph-node={node.entity.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isFocus}
                    aria-label={`${node.entity.name}, ${node.entity.type}, ${node.systemName}${node.isolated ? ", isolated entity" : ""}${node.hasHiddenNeighbors ? `, ${node.hiddenNeighborCount} unexpanded neighbors` : ""}`}
                    className={isFocus ? "kbSvgNode isFocus" : "kbSvgNode"}
                    transform={`translate(${node.x - nodeWidth / 2}, ${node.y - nodeHeight / 2})`}
                    onClick={() => selectEntity(node.entity.id)}
                    onKeyDown={(e) => onNodeKeyDown(e, node)}
                  >
                    <title>
                      {`${node.entity.name} (${node.entity.type} / ${node.systemName})`}
                    </title>
                    <rect
                      width={nodeWidth}
                      height={nodeHeight}
                      rx={11}
                      fill={isFocus ? "#183332" : "#161b24"}
                      stroke={
                        isFocus
                          ? "#69e4c3"
                          : node.isolated
                            ? "#7a6748"
                            : "#343b4a"
                      }
                      strokeWidth={isFocus ? 2.4 : 1.4}
                    />
                    <text x={12} y={22} fill="#989faf" fontSize="10">
                      {clip(`${node.systemName} / ${node.entity.type}`, 27)}
                    </text>
                    <text
                      x={12}
                      y={43}
                      fill={isFocus ? "#69e4c3" : "#eef1f7"}
                      fontSize="13.5"
                      fontWeight="600"
                    >
                      {clip(node.entity.name, 22)}
                    </text>
                    <text
                      x={12}
                      y={62}
                      fill={node.isolated ? "#e7c083" : "#89b7ff"}
                      fontSize="10.5"
                    >
                      {badge}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
          <p className="kbGraphHint">
            Use Tab and arrow keys to move across nodes, Enter to focus, E to
            expand a node, + or - to zoom, and 0 to reset.
          </p>
        </section>

        <aside className="kbGraphSide">
          {selectedEdge ? (
            <article className="kbDetail" aria-label="Selected link details">
              <div className="kbDetailHead">
                <small>
                  {selectedEdge.kind === "condition"
                    ? "Condition reference"
                    : "Directed relationship"}
                  {" / "}
                  {selectedEdge.confidence}
                  {selectedEdge.cycle ? " / cycle" : ""}
                </small>
                <button type="button" onClick={() => setSelectedEdgeId("")}>
                  Inspect entity
                </button>
              </div>
              <h2>{selectedEdge.label}</h2>
              <div className="kbEdgeRoute">
                <button
                  type="button"
                  onClick={() => selectEntity(selectedEdge.from)}
                >
                  {entityMap.get(selectedEdge.from)?.name ?? selectedEdge.from}
                </button>{" "}
                <ArrowRight size={14} />{" "}
                <button
                  type="button"
                  onClick={() => selectEntity(selectedEdge.to)}
                >
                  {entityMap.get(selectedEdge.to)?.name ?? selectedEdge.to}
                </button>
              </div>
              {selectedEdge.relationshipType && (
                <p>
                  Applies to relationship:{" "}
                  <strong>{selectedEdge.relationshipType}</strong>
                </p>
              )}
              {selectedEdge.properties.map((p) => (
                <div key={p.name}>
                  <div className="kbPair">
                    <span>{p.name}</span>
                    <strong>
                      {String(p.value)} {p.unit}
                    </strong>
                  </div>
                  {p.evidence && (
                    <EvidenceList
                      sources={p.evidence}
                      assets={assets}
                      open={open}
                    />
                  )}
                </div>
              ))}
              {selectedEdge.condition && (
                <div className="kbWhen">
                  <strong>
                    Group logic (
                    {selectedEdge.condition.logicTags.join(", ") || "Direct"})
                  </strong>
                  <ConditionTree
                    rule={selectedEdge.condition.expression}
                    entities={entityMap}
                    onSelect={selectEntity}
                  />
                </div>
              )}
              <EvidenceList
                sources={selectedEdge.evidence}
                assets={assets}
                open={open}
              />
            </article>
          ) : selectedEntity ? (
            <article className="kbDetail" aria-label="Selected entity details">
              <small>
                {systemMap.get(selectedEntity.system)?.name ??
                  selectedEntity.system}{" "}
                / {selectedEntity.type}
              </small>
              <h2>{selectedEntity.name}</h2>
              <code>{selectedEntity.id}</code>
              {selectedEntity.description && (
                <p>{selectedEntity.description}</p>
              )}
              {selectedEntity.properties?.map((p) => (
                <div key={p.name}>
                  <div className="kbPair">
                    <span>{p.name}</span>
                    <strong>
                      {String(p.value)} {p.unit}
                    </strong>
                  </div>
                  {p.evidence && (
                    <EvidenceList
                      sources={p.evidence}
                      assets={assets}
                      open={open}
                    />
                  )}
                </div>
              ))}
              {selectedEntity.when && (
                <div className="kbWhen">
                  <strong>Conditions</strong>
                  <ConditionTree
                    rule={selectedEntity.when}
                    entities={entityMap}
                    onSelect={selectEntity}
                  />
                </div>
              )}
              <EvidenceList
                sources={selectedEntity.evidence}
                assets={assets}
                open={open}
              />
            </article>
          ) : null}

          <section
            className="kbTextSync"
            aria-label="Synchronized graph text view"
          >
            <h3>
              Visible nodes <span>{graph.nodes.length}</span>
            </h3>
            {graph.nodes.map((node) => (
              <div className="kbSyncRow" key={node.entity.id}>
                <button
                  type="button"
                  aria-pressed={node.entity.id === graph.focusId}
                  onClick={() => selectEntity(node.entity.id)}
                >
                  <span>{node.entity.name}</span>
                  <small>
                    {node.systemName} / {node.entity.type}
                    {node.isolated ? " / isolated" : ""}
                  </small>
                </button>
                {node.hasHiddenNeighbors && (
                  <button
                    type="button"
                    className="kbExpandBtn"
                    onClick={() => expandNode(node.entity.id)}
                  >
                    Expand (+{node.hiddenNeighborCount})
                  </button>
                )}
              </div>
            ))}

            <h3>
              Directed relationships <span>{relEdges.length}</span>
            </h3>
            {relEdges.length ? (
              relEdges.map((edge) => (
                <div className="kbSyncItem" key={edge.id}>
                  <button
                    type="button"
                    aria-pressed={selectedEdgeId === edge.id}
                    onClick={() => setSelectedEdgeId(edge.id)}
                  >
                    <span>
                      {entityMap.get(edge.from)?.name ?? edge.from}{" "}
                      <ArrowRight size={13} /> {edge.label}{" "}
                      <ArrowRight size={13} />{" "}
                      {entityMap.get(edge.to)?.name ?? edge.to}
                    </span>
                    <small>
                      {edge.confidence}
                      {edge.cycle ? " / cycle" : ""}
                      {edge.properties.length
                        ? " / " +
                          edge.properties
                            .map((p) =>
                              `${p.name}: ${p.value} ${p.unit ?? ""}`.trim(),
                            )
                            .join(", ")
                        : ""}
                    </small>
                  </button>
                </div>
              ))
            ) : (
              <p>No directed relationships match the current filters.</p>
            )}

            <h3>
              Condition references <span>{condEdges.length}</span>
            </h3>
            {condEdges.length ? (
              condEdges.map((edge) => (
                <div className="kbSyncItem" key={edge.id}>
                  <button
                    type="button"
                    aria-pressed={selectedEdgeId === edge.id}
                    onClick={() => setSelectedEdgeId(edge.id)}
                  >
                    <span>
                      {entityMap.get(edge.from)?.name ?? edge.from}{" "}
                      <ArrowRight size={13} />{" "}
                      {edge.relationshipType
                        ? `${edge.relationshipType} (${entityMap.get(edge.to)?.name ?? edge.to})`
                        : (entityMap.get(edge.to)?.name ?? edge.to)}
                    </span>
                    <small>
                      {edge.label} / {edge.confidence}
                      {edge.cycle ? " / cycle" : ""}
                    </small>
                  </button>
                  {edge.condition && (
                    <ConditionTree
                      rule={edge.condition.expression}
                      entities={entityMap}
                      onSelect={selectEntity}
                    />
                  )}
                </div>
              ))
            ) : (
              <p>No condition references match the current filters.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
