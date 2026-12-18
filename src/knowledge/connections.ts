import type {
  Condition,
  Entity,
  GameKnowledge,
  Relationship,
} from "./schema.ts";

export function citations(fact: Entity | Relationship) {
  return [
    ...fact.evidence,
    ...(fact.properties ?? []).flatMap((p) => p.evidence ?? []),
  ];
}

// Keep every occurrence and its path. An alternative or a negated comparison
// cannot be interpreted as a mandatory prerequisite.
export function* comparisons(
  rule: Condition,
  path = "when",
): Generator<{
  path: string;
  comparison: Extract<Condition, { entity: string }>;
}> {
  if ("entity" in rule) {
    yield { path, comparison: rule };
    return;
  }
  if ("not" in rule) {
    yield* comparisons(rule.not, path + ".not");
    return;
  }
  const group = "all" in rule ? "all" : "any";
  const children = "all" in rule ? rule.all : rule.any;
  for (const [index, child] of children.entries())
    yield* comparisons(child, path + "." + group + "." + index);
}

export function connections(graph: GameKnowledge) {
  const owners = new Map(graph.entities.map((n) => [n.id, n.system]));
  const links = graph.relationships.flatMap((link) => {
    const fromSystem = owners.get(link.from)!,
      toSystem = owners.get(link.to)!;
    return fromSystem === toSystem
      ? []
      : [
          {
            id: link.id,
            type: link.type,
            from: link.from,
            to: link.to,
            fromSystem,
            toSystem,
            evidence: link.evidence,
          },
        ];
  });
  function conditions(fact: Entity | Relationship) {
    const target = "system" in fact ? fact.id : fact.to;
    const targetSystem = owners.get(target)!;
    if (!fact.when) return [];
    return [...comparisons(fact.when)].flatMap(({ path, comparison }) => {
      const sourceSystem = owners.get(comparison.entity)!;
      if (sourceSystem === targetSystem) return [];
      return [
        {
          owner: "system" in fact ? "entity" : "relationship",
          id: fact.id,
          sourceSystem,
          targetSystem,
          target,
          path,
          comparison,
        },
      ];
    });
  }
  const conditionsAcross = [
    ...graph.entities.flatMap(conditions),
    ...graph.relationships.flatMap(conditions),
  ];
  const usage = new Map<string, Set<string>>();
  for (const fact of [...graph.entities, ...graph.relationships]) {
    const owner = "system" in fact ? fact.system : owners.get(fact.from)!;
    if ("from" in fact && owner !== owners.get(fact.to)) continue;
    for (const { file } of citations(fact)) {
      if (!usage.has(file)) usage.set(file, new Set());
      usage.get(file)!.add(owner);
    }
  }
  const shared = [...usage]
    .filter(([, owners]) => owners.size > 1)
    .map(([file, ids]) => ({ file, systems: [...ids].sort() }));
  return { links, conditions: conditionsAcross, sharedEvidence: shared };
}
