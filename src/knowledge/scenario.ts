import type {
  Condition,
  Entity,
  Evidence,
  GameKnowledge,
  Property,
  Relationship,
} from "./schema.ts";

export type Scalar = string | number | boolean;
export type EvalStatus = "satisfied" | "unmet" | "unknown";

/** Map from `${entityId}:${propertyName}` to a temporary scalar, or `null` when explicitly marked missing. */
export type ScenarioInputs = Record<string, Scalar | null | undefined>;

export interface MissingInput {
  entityId: string;
  entityName: string;
  property: string;
}

export interface UnsupportedRule {
  path: string;
  reason: string;
}

export interface EvaluatedComparison {
  kind: "comparison";
  path: string;
  entityId: string;
  entityName: string;
  property: string;
  operator: Extract<Condition, { entity: string }>["operator"];
  expected: Scalar;
  actual: Scalar | undefined;
  source: "override" | "baseline" | "missing";
  status: EvalStatus;
  reason: string;
  evidence: Evidence[];
  unsupported?: string;
}

export interface EvaluatedGroup {
  kind: "all" | "any" | "not";
  path: string;
  status: EvalStatus;
  reason: string;
  children: EvaluatedCondition[];
}

export type EvaluatedCondition = EvaluatedComparison | EvaluatedGroup;

export interface RuleEvaluation {
  ownerKind: "entity" | "relationship";
  ownerId: string;
  ownerLabel: string;
  targetEntityId: string;
  targetEntityName: string;
  relationshipType?: string;
  hasCondition: boolean;
  status: EvalStatus | "unconditional";
  summary: string;
  condition?: EvaluatedCondition;
  missingInputs: MissingInput[];
  unsupportedRules: UnsupportedRule[];
  evidence: Evidence[];
  confidence: "observed" | "inferred";
}

export interface PropertyFact {
  ownerKind: "entity" | "relationship";
  ownerLabel: string;
  property: Property;
  evidence: Evidence[];
}

export interface EntityScenarioReport {
  entity: Entity;
  systemName: string;
  rules: RuleEvaluation[];
  documentedProperties: PropertyFact[];
  missingInputs: MissingInput[];
  unsupportedRules: UnsupportedRule[];
  affordabilityNote: string;
  acquisitionNote: string;
}

export interface ScenarioDiffItem {
  ownerKind: "entity" | "relationship";
  ownerId: string;
  ownerLabel: string;
  targetEntityId: string;
  before: EvalStatus | "unconditional";
  after: EvalStatus | "unconditional";
}

export interface ScenarioComparison {
  baseline: EntityScenarioReport;
  candidate: EntityScenarioReport;
  changedRules: ScenarioDiffItem[];
  projectChanges: ScenarioDiffItem[];
}

export function inputKey(entityId: string, property: string) {
  return `${entityId}:${property}`;
}

export function baselineInputs(data: GameKnowledge): ScenarioInputs {
  const inputs: ScenarioInputs = {};
  for (const entity of data.entities) {
    for (const prop of entity.properties ?? []) {
      inputs[inputKey(entity.id, prop.name)] = prop.value;
    }
  }
  return inputs;
}

function resolveInput(
  entityId: string,
  propertyName: string,
  entityMap: Map<string, Entity>,
  overrides: ScenarioInputs,
): { value: Scalar | undefined; source: "override" | "baseline" | "missing" } {
  const key = inputKey(entityId, propertyName);
  if (Object.hasOwn(overrides, key)) {
    const val = overrides[key];
    if (val === null || val === undefined) {
      return { value: undefined, source: "missing" };
    }
    return { value: val, source: "override" };
  }
  const prop = entityMap
    .get(entityId)
    ?.properties?.find((p) => p.name === propertyName);
  if (prop !== undefined) {
    return { value: prop.value, source: "baseline" };
  }
  return { value: undefined, source: "missing" };
}

function compareScalars(
  actual: Scalar,
  operator: EvaluatedComparison["operator"],
  expected: Scalar,
): { ok: true; pass: boolean } | { ok: false; reason: string } {
  if (typeof actual !== typeof expected) {
    return {
      ok: false,
      reason: `Unsupported type mismatch: cannot compare ${typeof actual} with ${typeof expected} using ${operator}`,
    };
  }
  if (typeof actual === "number" && typeof expected === "number") {
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) {
      return {
        ok: false,
        reason: `Unsupported non-finite number for ${operator}`,
      };
    }
    switch (operator) {
      case "==":
        return { ok: true, pass: actual === expected };
      case "!=":
        return { ok: true, pass: actual !== expected };
      case ">":
        return { ok: true, pass: actual > expected };
      case ">=":
        return { ok: true, pass: actual >= expected };
      case "<":
        return { ok: true, pass: actual < expected };
      case "<=":
        return { ok: true, pass: actual <= expected };
    }
  }
  if (operator === "==") return { ok: true, pass: actual === expected };
  if (operator === "!=") return { ok: true, pass: actual !== expected };
  return {
    ok: false,
    reason: `Unsupported operator ${operator} for ${typeof actual} values`,
  };
}

function collectDiagnostics(
  node: EvaluatedCondition,
  entityMap: Map<string, Entity>,
  missing: Map<string, MissingInput>,
  unsupported: UnsupportedRule[],
) {
  if (node.kind === "comparison") {
    if (node.source === "missing") {
      const k = inputKey(node.entityId, node.property);
      if (!missing.has(k)) {
        missing.set(k, {
          entityId: node.entityId,
          entityName: entityMap.get(node.entityId)?.name ?? node.entityId,
          property: node.property,
        });
      }
    }
    if (node.unsupported) {
      unsupported.push({ path: node.path, reason: node.unsupported });
    }
    return;
  }
  for (const child of node.children) {
    collectDiagnostics(child, entityMap, missing, unsupported);
  }
}

/** Evaluate a Condition expression under three-valued logic without mutating knowledge data. */
export function evaluateCondition(
  rule: Condition,
  data: GameKnowledge,
  overrides: ScenarioInputs = {},
  ownerEvidence: Evidence[] = [],
  path = "when",
): EvaluatedCondition {
  const entityMap = new Map(data.entities.map((e) => [e.id, e]));
  return evalNode(rule, entityMap, overrides, ownerEvidence, path);
}

function evalNode(
  rule: Condition,
  entityMap: Map<string, Entity>,
  overrides: ScenarioInputs,
  ownerEvidence: Evidence[],
  path: string,
): EvaluatedCondition {
  if ("entity" in rule) {
    const entity = entityMap.get(rule.entity);
    const entityName = entity?.name ?? rule.entity;
    const propDef = entity?.properties?.find((p) => p.name === rule.property);
    const evidence = propDef?.evidence ?? entity?.evidence ?? ownerEvidence;
    const resolved = resolveInput(
      rule.entity,
      rule.property,
      entityMap,
      overrides,
    );
    if (resolved.value === undefined) {
      return {
        kind: "comparison",
        path,
        entityId: rule.entity,
        entityName,
        property: rule.property,
        operator: rule.operator,
        expected: rule.value,
        actual: undefined,
        source: "missing",
        status: "unknown",
        reason: `Missing input for ${entityName}.${rule.property}`,
        evidence,
      };
    }
    const cmp = compareScalars(resolved.value, rule.operator, rule.value);
    if (!cmp.ok) {
      return {
        kind: "comparison",
        path,
        entityId: rule.entity,
        entityName,
        property: rule.property,
        operator: rule.operator,
        expected: rule.value,
        actual: resolved.value,
        source: resolved.source,
        status: "unknown",
        reason: cmp.reason,
        evidence,
        unsupported: cmp.reason,
      };
    }
    return {
      kind: "comparison",
      path,
      entityId: rule.entity,
      entityName,
      property: rule.property,
      operator: rule.operator,
      expected: rule.value,
      actual: resolved.value,
      source: resolved.source,
      status: cmp.pass ? "satisfied" : "unmet",
      reason: `${entityName}.${rule.property} (${JSON.stringify(resolved.value)}) ${rule.operator} ${JSON.stringify(rule.value)} is ${cmp.pass ? "satisfied" : "unmet"}`,
      evidence,
    };
  }

  if ("not" in rule) {
    const child = evalNode(
      rule.not,
      entityMap,
      overrides,
      ownerEvidence,
      path + ".not",
    );
    const status: EvalStatus =
      child.status === "satisfied"
        ? "unmet"
        : child.status === "unmet"
          ? "satisfied"
          : "unknown";
    const reason =
      status === "satisfied"
        ? "Negated condition is unmet, so Not is satisfied"
        : status === "unmet"
          ? "Negated condition is satisfied, so Not is unmet"
          : "Negated condition is unknown";
    return {
      kind: "not",
      path,
      status,
      reason,
      children: [child],
    };
  }

  if ("all" in rule) {
    const children = rule.all.map((child, idx) =>
      evalNode(
        child,
        entityMap,
        overrides,
        ownerEvidence,
        path + ".all." + idx,
      ),
    );
    const unmetCount = children.filter((c) => c.status === "unmet").length;
    const unknownCount = children.filter((c) => c.status === "unknown").length;
    const status: EvalStatus =
      unmetCount > 0 ? "unmet" : unknownCount > 0 ? "unknown" : "satisfied";
    const reason =
      status === "satisfied"
        ? `All ${children.length} conditions are satisfied`
        : status === "unmet"
          ? `${unmetCount} of ${children.length} required conditions are unmet`
          : `${unknownCount} of ${children.length} required conditions are unknown`;
    return {
      kind: "all",
      path,
      status,
      reason,
      children,
    };
  }

  const children = rule.any.map((child, idx) =>
    evalNode(child, entityMap, overrides, ownerEvidence, path + ".any." + idx),
  );
  const satCount = children.filter((c) => c.status === "satisfied").length;
  const unknownCount = children.filter((c) => c.status === "unknown").length;
  const status: EvalStatus =
    satCount > 0 ? "satisfied" : unknownCount > 0 ? "unknown" : "unmet";
  const reason =
    status === "satisfied"
      ? `${satCount} of ${children.length} alternative conditions satisfied`
      : status === "unknown"
        ? `No alternative satisfied and ${unknownCount} unknown`
        : `None of ${children.length} alternative conditions satisfied`;
  return {
    kind: "any",
    path,
    status,
    reason,
    children,
  };
}

function evaluateOwnerRule(
  owner: Entity | Relationship,
  ownerKind: "entity" | "relationship",
  entityMap: Map<string, Entity>,
  overrides: ScenarioInputs,
): RuleEvaluation {
  const targetId = "system" in owner ? owner.id : owner.to;
  const targetName = entityMap.get(targetId)?.name ?? targetId;
  const ownerLabel =
    "system" in owner
      ? owner.name
      : `${entityMap.get(owner.from)?.name ?? owner.from} -> ${owner.type} -> ${targetName}`;
  const confidence = owner.evidence.some((e) => e.confidence === "inferred")
    ? "inferred"
    : "observed";
  if (!owner.when) {
    return {
      ownerKind,
      ownerId: owner.id,
      ownerLabel,
      targetEntityId: targetId,
      targetEntityName: targetName,
      relationshipType: "system" in owner ? undefined : owner.type,
      hasCondition: false,
      status: "unconditional",
      summary:
        ownerKind === "relationship"
          ? `Unconditional link (${owner.type})`
          : "No unlock condition recorded",
      missingInputs: [],
      unsupportedRules: [],
      evidence: owner.evidence,
      confidence,
    };
  }
  const condition = evalNode(
    owner.when,
    entityMap,
    overrides,
    owner.evidence,
    "when",
  );
  const missing = new Map<string, MissingInput>();
  const unsupported: UnsupportedRule[] = [];
  collectDiagnostics(condition, entityMap, missing, unsupported);
  return {
    ownerKind,
    ownerId: owner.id,
    ownerLabel,
    targetEntityId: targetId,
    targetEntityName: targetName,
    relationshipType: "system" in owner ? undefined : owner.type,
    hasCondition: true,
    status: condition.status,
    summary: condition.reason,
    condition,
    missingInputs: [...missing.values()],
    unsupportedRules: unsupported,
    evidence: owner.evidence,
    confidence,
  };
}

/** Evaluate all rules, properties and distinctions for an entity under one scenario. */
export function evaluateEntityScenario(
  data: GameKnowledge,
  entityId: string,
  overrides: ScenarioInputs = {},
): EntityScenarioReport {
  const entityMap = new Map(data.entities.map((e) => [e.id, e]));
  const systemMap = new Map(data.systems.map((s) => [s.id, s.name]));
  const entity = entityMap.get(entityId) ?? data.entities[0];
  if (!entity) {
    throw Error("Cannot evaluate scenario for an empty knowledge document");
  }

  const incident = data.relationships.filter(
    (r) => r.to === entity.id || r.from === entity.id,
  );
  const rules: RuleEvaluation[] = [];
  if (entity.when) {
    rules.push(evaluateOwnerRule(entity, "entity", entityMap, overrides));
  }
  for (const rel of incident) {
    if (rel.when || rel.to === entity.id) {
      rules.push(evaluateOwnerRule(rel, "relationship", entityMap, overrides));
    }
  }

  const documentedProperties: PropertyFact[] = [
    ...(entity.properties ?? []).map((property) => ({
      ownerKind: "entity" as const,
      ownerLabel: entity.name,
      property,
      evidence: property.evidence ?? entity.evidence,
    })),
    ...incident.flatMap((rel) =>
      (rel.properties ?? []).map((property) => ({
        ownerKind: "relationship" as const,
        ownerLabel: `${entityMap.get(rel.from)?.name ?? rel.from} -> ${rel.type} -> ${entityMap.get(rel.to)?.name ?? rel.to}`,
        property,
        evidence: property.evidence ?? rel.evidence,
      })),
    ),
  ];

  const missingMap = new Map<string, MissingInput>();
  const unsupportedRules: UnsupportedRule[] = [];
  for (const r of rules) {
    for (const m of r.missingInputs)
      missingMap.set(inputKey(m.entityId, m.property), m);
    unsupportedRules.push(...r.unsupportedRules);
  }

  const hasPropertyFacts = documentedProperties.length > 0;
  const affordabilityNote = hasPropertyFacts
    ? "Documented values and units are listed separately from condition checks. Affordability is not evaluated unless a condition in the source explicitly compares player resources against a cost."
    : "No resource cost or numeric property is recorded on this entity or its links.";

  const acquisitionNote =
    "Satisfied conditions establish only what the cited rules declare (for example availability or activation). GameAtlas does not claim player ownership or actual acquisition from eligibility alone.";

  return {
    entity,
    systemName: systemMap.get(entity.system) ?? entity.system,
    rules,
    documentedProperties,
    missingInputs: [...missingMap.values()],
    unsupportedRules,
    affordabilityNote,
    acquisitionNote,
  };
}

/** Compare two temporary scenarios for a focused entity and across all rules in the project. */
export function compareScenarios(
  data: GameKnowledge,
  entityId: string,
  scenarioA: ScenarioInputs,
  scenarioB: ScenarioInputs,
): ScenarioComparison {
  const entityMap = new Map(data.entities.map((e) => [e.id, e]));
  const baseline = evaluateEntityScenario(data, entityId, scenarioA);
  const candidate = evaluateEntityScenario(data, entityId, scenarioB);

  const changedRules: ScenarioDiffItem[] = [];
  baseline.rules.forEach((beforeRule, idx) => {
    const afterRule = candidate.rules[idx];
    if (afterRule && beforeRule.status !== afterRule.status) {
      changedRules.push({
        ownerKind: beforeRule.ownerKind,
        ownerId: beforeRule.ownerId,
        ownerLabel: beforeRule.ownerLabel,
        targetEntityId: beforeRule.targetEntityId,
        before: beforeRule.status,
        after: afterRule.status,
      });
    }
  });

  const projectChanges: ScenarioDiffItem[] = [];
  for (const entity of data.entities) {
    if (!entity.when) continue;
    const a = evaluateOwnerRule(entity, "entity", entityMap, scenarioA);
    const b = evaluateOwnerRule(entity, "entity", entityMap, scenarioB);
    if (a.status !== b.status) {
      projectChanges.push({
        ownerKind: "entity",
        ownerId: entity.id,
        ownerLabel: entity.name,
        targetEntityId: entity.id,
        before: a.status,
        after: b.status,
      });
    }
  }
  for (const rel of data.relationships) {
    if (!rel.when) continue;
    const a = evaluateOwnerRule(rel, "relationship", entityMap, scenarioA);
    const b = evaluateOwnerRule(rel, "relationship", entityMap, scenarioB);
    if (a.status !== b.status) {
      projectChanges.push({
        ownerKind: "relationship",
        ownerId: rel.id,
        ownerLabel: a.ownerLabel,
        targetEntityId: rel.to,
        before: a.status,
        after: b.status,
      });
    }
  }

  return { baseline, candidate, changedRules, projectChanges };
}
