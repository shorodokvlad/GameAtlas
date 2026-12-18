import { comparisons } from "./connections.ts";
import type {
  Condition,
  Entity,
  Evidence,
  GameKnowledge,
  Property,
  Relationship,
} from "./schema.ts";

export type EdgeKind = "relationship" | "condition";
export type EdgeFilter = "all" | "relationships" | "conditions";
export type ConfidenceFilter = "all" | "observed" | "inferred";
export type LogicOperator = "All" | "Any" | "Not";

export interface ConditionComparison {
  path: string;
  entity: string;
  property: string;
  operator: Extract<Condition, { entity: string }>["operator"];
  value: string | number | boolean;
}

export interface ConditionSummary {
  logicTags: LogicOperator[];
  expression: Condition;
  comparisons: ConditionComparison[];
}

export interface RawGraphEdge {
  id: string;
  kind: EdgeKind;
  from: string;
  to: string;
  label: string;
  relationshipId?: string;
  relationshipType?: string;
  properties: Property[];
  condition?: ConditionSummary;
  evidence: Evidence[];
  confidence: "observed" | "inferred";
}

export interface GraphEdge extends RawGraphEdge {
  cycle: boolean;
  lane: number;
  totalLanes: number;
}

export interface GraphNode {
  entity: Entity;
  systemName: string;
  hop: number;
  expanded: boolean;
  isolated: boolean;
  hasHiddenNeighbors: boolean;
  hiddenNeighborCount: number;
  inDegree: number;
  outDegree: number;
  x: number;
  y: number;
}

export interface GraphOptions {
  focusId?: string;
  depth?: number;
  expandedIds?: ReadonlySet<string>;
  showAll?: boolean;
  edgeFilter?: EdgeFilter;
  systemId?: string;
  confidence?: ConfidenceFilter;
}

export interface ProgressionGraph {
  focusId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  isolatedIds: string[];
  totalEntities: number;
  totalRelationships: number;
  totalConditionEdges: number;
  hasMore: boolean;
}

const colGap = 300;
const rowGap = 152;

function collectLogicTags(rule: Condition, found = new Set<LogicOperator>()) {
  if ("entity" in rule) return found;
  if ("all" in rule) {
    found.add("All");
    for (const child of rule.all) collectLogicTags(child, found);
  } else if ("any" in rule) {
    found.add("Any");
    for (const child of rule.any) collectLogicTags(child, found);
  } else {
    found.add("Not");
    collectLogicTags(rule.not, found);
  }
  return found;
}

function summarizeCondition(
  rule: Condition,
  items: ConditionComparison[],
): string {
  const tags = [...collectLogicTags(rule)];
  if (!tags.length && items.length === 1) {
    const c = items[0];
    return `${c.property} ${c.operator} ${JSON.stringify(c.value)}`;
  }
  const prefix = tags.join(" / ");
  const count = items.length === 1 ? "1 check" : `${items.length} checks`;
  return prefix ? `${prefix} (${count})` : count;
}

function edgeConfidence(evidence: Evidence[]): "observed" | "inferred" {
  return evidence.some((e) => e.confidence === "inferred")
    ? "inferred"
    : "observed";
}

function extractConditionEdges(
  owner: Entity | Relationship,
  prefix: string,
  targetId: string,
  relationshipId?: string,
  relationshipType?: string,
): RawGraphEdge[] {
  if (!owner.when) return [];
  const grouped = new Map<string, ConditionComparison[]>();
  for (const { path, comparison } of comparisons(owner.when)) {
    const list = grouped.get(comparison.entity) ?? [];
    list.push({ path, ...comparison });
    grouped.set(comparison.entity, list);
  }
  const logicTags = [...collectLogicTags(owner.when)];
  const confidence = edgeConfidence(owner.evidence);
  const label = summarizeCondition(owner.when, [...grouped.values()].flat());
  return [...grouped.entries()].map(([sourceId, list]) => ({
    id: `${prefix}:${owner.id}:${sourceId}`,
    kind: "condition",
    from: sourceId,
    to: targetId,
    label,
    relationshipId,
    relationshipType,
    properties: [],
    condition: {
      logicTags,
      expression: owner.when!,
      comparisons: list,
    },
    evidence: owner.evidence,
    confidence,
  }));
}

/** Extract all directed relationship edges and condition reference edges from a knowledge document. */
export function extractGraphEdges(data: GameKnowledge): RawGraphEdge[] {
  const relationshipEdges: RawGraphEdge[] = data.relationships.map((r) => ({
    id: `rel:${r.id}`,
    kind: "relationship",
    from: r.from,
    to: r.to,
    label: r.type,
    relationshipId: r.id,
    properties: r.properties ?? [],
    evidence: r.evidence,
    confidence: edgeConfidence(r.evidence),
  }));
  const conditionEdges: RawGraphEdge[] = [
    ...data.entities.flatMap((e) =>
      extractConditionEdges(e, "cond:entity", e.id),
    ),
    ...data.relationships.flatMap((r) =>
      extractConditionEdges(r, "cond:rel", r.to, r.id, r.type),
    ),
  ];
  return [...relationshipEdges, ...conditionEdges];
}

function matchesEdgeFilters(
  edge: RawGraphEdge,
  edgeFilter: EdgeFilter,
  confidence: ConfidenceFilter,
) {
  if (edgeFilter === "relationships" && edge.kind !== "relationship")
    return false;
  if (edgeFilter === "conditions" && edge.kind !== "condition") return false;
  if (confidence !== "all" && edge.confidence !== confidence) return false;
  return true;
}

function findCycleEdges(
  nodeIds: Set<string>,
  edges: RawGraphEdge[],
): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const id of nodeIds) outgoing.set(id, []);
  for (const edge of edges) {
    if (edge.from !== edge.to) outgoing.get(edge.from)?.push(edge.to);
  }
  const cyclic = new Set<string>();
  function reaches(start: string, goal: string): boolean {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length) {
      const current = queue.shift()!;
      for (const next of outgoing.get(current) ?? []) {
        if (next === goal) return true;
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  }
  for (const edge of edges) {
    if (edge.from === edge.to || reaches(edge.to, edge.from))
      cyclic.add(edge.id);
  }
  return cyclic;
}

/** Build a neighborhood progression graph anchored at the selected entity. */
export function buildProgressionGraph(
  data: GameKnowledge,
  options: GraphOptions = {},
): ProgressionGraph {
  const entityMap = new Map(data.entities.map((e) => [e.id, e]));
  const systemMap = new Map(data.systems.map((s) => [s.id, s.name]));
  const rawEdges = extractGraphEdges(data);
  const totalRelationships = rawEdges.filter(
    (e) => e.kind === "relationship",
  ).length;
  const totalConditionEdges = rawEdges.length - totalRelationships;

  if (!data.entities.length) {
    return {
      focusId: "",
      nodes: [],
      edges: [],
      isolatedIds: [],
      totalEntities: 0,
      totalRelationships,
      totalConditionEdges,
      hasMore: false,
    };
  }

  const focusId =
    options.focusId && entityMap.has(options.focusId)
      ? options.focusId
      : data.entities[0].id;
  const depth = Math.max(0, options.depth ?? 1);
  const expandedIds = options.expandedIds ?? new Set<string>();
  const edgeFilter = options.edgeFilter ?? "all";
  const systemId = options.systemId ?? "";
  const confidence = options.confidence ?? "all";

  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  const allIncident = new Map<string, Set<string>>();
  for (const e of data.entities) {
    inDegree.set(e.id, 0);
    outDegree.set(e.id, 0);
    allIncident.set(e.id, new Set());
  }
  for (const edge of rawEdges) {
    outDegree.set(edge.from, (outDegree.get(edge.from) ?? 0) + 1);
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
    allIncident.get(edge.from)?.add(edge.to);
    allIncident.get(edge.to)?.add(edge.from);
  }

  const isolatedIds = data.entities
    .filter(
      (e) =>
        (inDegree.get(e.id) ?? 0) === 0 && (outDegree.get(e.id) ?? 0) === 0,
    )
    .map((e) => e.id);

  const filteredPool = rawEdges.filter((edge) =>
    matchesEdgeFilters(edge, edgeFilter, confidence),
  );
  const adjacent = new Map<string, { target: string; dir: 1 | -1 }[]>();
  for (const e of data.entities) adjacent.set(e.id, []);
  for (const edge of filteredPool) {
    const otherFitsSystem = (id: string) =>
      !systemId || id === focusId || entityMap.get(id)?.system === systemId;
    if (otherFitsSystem(edge.from) && otherFitsSystem(edge.to)) {
      adjacent.get(edge.from)?.push({ target: edge.to, dir: 1 });
      if (edge.from !== edge.to)
        adjacent.get(edge.to)?.push({ target: edge.from, dir: -1 });
    }
  }

  const hopOf = new Map<string, number>([[focusId, 0]]);
  const colOf = new Map<string, number>([[focusId, 0]]);
  const queue = [focusId];

  while (queue.length) {
    const current = queue.shift()!;
    const currentHop = hopOf.get(current)!;
    const canExpand =
      options.showAll || currentHop < depth || expandedIds.has(current);
    if (!canExpand) continue;
    for (const { target, dir } of adjacent.get(current) ?? []) {
      if (!hopOf.has(target)) {
        hopOf.set(target, currentHop + 1);
        colOf.set(target, (colOf.get(current) ?? 0) + dir);
        queue.push(target);
      }
    }
  }

  if (options.showAll) {
    let extraCol = Math.max(0, ...colOf.values()) + 1;
    for (const e of data.entities) {
      if (hopOf.has(e.id)) continue;
      if (systemId && e.system !== systemId) continue;
      hopOf.set(e.id, depth + 1);
      colOf.set(e.id, extraCol);
      extraCol++;
    }
  }

  const visibleIds = new Set(hopOf.keys());
  const visibleRawEdges = filteredPool.filter(
    (edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to),
  );

  // Assign deterministic lanes for parallel, opposite, or self-loop edges.
  const pairGroups = new Map<string, RawGraphEdge[]>();
  for (const edge of visibleRawEdges) {
    const pairKey =
      edge.from <= edge.to
        ? `${edge.from}\0${edge.to}`
        : `${edge.to}\0${edge.from}`;
    const list = pairGroups.get(pairKey) ?? [];
    list.push(edge);
    pairGroups.set(pairKey, list);
  }
  const cyclicIds = findCycleEdges(visibleIds, visibleRawEdges);
  const edges: GraphEdge[] = visibleRawEdges.map((edge) => {
    const pairKey =
      edge.from <= edge.to
        ? `${edge.from}\0${edge.to}`
        : `${edge.to}\0${edge.from}`;
    const group = pairGroups.get(pairKey)!;
    return {
      ...edge,
      cycle: cyclicIds.has(edge.id),
      lane: group.indexOf(edge),
      totalLanes: group.length,
    };
  });

  // Group nodes by column for deterministic layered coordinates.
  const columns = new Map<number, Entity[]>();
  for (const id of visibleIds) {
    const col = colOf.get(id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(entityMap.get(id)!);
    columns.set(col, list);
  }
  const sortedCols = [...columns.keys()].sort((a, b) => a - b);
  const positions = new Map<string, { x: number; y: number }>();
  for (const col of sortedCols) {
    const list = columns.get(col)!;
    list.sort((a, b) => {
      const hopDiff = (hopOf.get(a.id) ?? 0) - (hopOf.get(b.id) ?? 0);
      if (hopDiff !== 0) return hopDiff;
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
    list.forEach((entity, index) => {
      positions.set(entity.id, {
        x: col * colGap,
        y: (index - (list.length - 1) / 2) * rowGap,
      });
    });
  }

  const nodes: GraphNode[] = [...visibleIds]
    .map((id) => {
      const entity = entityMap.get(id)!;
      const neighbors = adjacent.get(id) ?? [];
      const hidden = new Set(
        neighbors.map((n) => n.target).filter((t) => !visibleIds.has(t)),
      );
      const pos = positions.get(id)!;
      return {
        entity,
        systemName: systemMap.get(entity.system) ?? entity.system,
        hop: hopOf.get(id)!,
        expanded: expandedIds.has(id),
        isolated:
          (inDegree.get(id) ?? 0) === 0 && (outDegree.get(id) ?? 0) === 0,
        hasHiddenNeighbors: hidden.size > 0,
        hiddenNeighborCount: hidden.size,
        inDegree: inDegree.get(id) ?? 0,
        outDegree: outDegree.get(id) ?? 0,
        x: pos.x,
        y: pos.y,
      };
    })
    .sort(
      (a, b) =>
        a.hop - b.hop ||
        a.x - b.x ||
        a.y - b.y ||
        a.entity.name.localeCompare(b.entity.name),
    );

  const hasMore =
    nodes.some((n) => n.hasHiddenNeighbors) ||
    visibleIds.size <
      data.entities.filter((e) => !systemId || e.system === systemId).length;

  return {
    focusId,
    nodes,
    edges,
    isolatedIds,
    totalEntities: data.entities.length,
    totalRelationships,
    totalConditionEdges,
    hasMore,
  };
}
