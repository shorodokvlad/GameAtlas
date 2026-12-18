import { knowledgeSchema, type Condition, type Property } from "./schema.ts";

export const maxKnowledgeBytes = 4 * 1024 * 1024;

type Path = (string | number)[];

// Resolve references after indexing the complete project. Forward links and cycles are legal.
const document = knowledgeSchema.superRefine((data, ctx) => {
  function issue(path: Path, message: string) {
    ctx.addIssue({ code: "custom", path, message });
  }
  function unique(items: { id: string }[], key: string) {
    const ids = new Set<string>();
    items.forEach(({ id }, i) => {
      if (ids.has(id)) issue([key, i, "id"], "Duplicate ID " + id);
      ids.add(id);
    });
    return ids;
  }
  const systems = unique(data.systems, "systems");
  const entities = unique(data.entities, "entities");
  unique(data.relationships, "relationships");

  function properties(items: Property[] | undefined, path: Path) {
    const fields = new Map<string, Property>();
    items?.forEach((item, i) => {
      if (fields.has(item.name))
        issue(
          [...path, "properties", i, "name"],
          "Duplicate property " + item.name,
        );
      fields.set(item.name, item);
    });
    return fields;
  }
  const fields = new Map<string, Map<string, Property>>();
  data.entities.forEach((entity, i) => {
    if (!systems.has(entity.system))
      issue(["entities", i, "system"], "Unknown system " + entity.system);
    fields.set(entity.id, properties(entity.properties, ["entities", i]));
  });

  function check(rule: Condition, path: Path): void {
    if ("not" in rule) return check(rule.not, [...path, "not"]);
    if ("all" in rule)
      return rule.all.forEach((child, i) => check(child, [...path, "all", i]));
    if ("any" in rule)
      return rule.any.forEach((child, i) => check(child, [...path, "any", i]));
    const target = fields.get(rule.entity);
    if (!target)
      return issue([...path, "entity"], "Unknown entity " + rule.entity);
    const field = target.get(rule.property);
    if (!field)
      return issue(
        [...path, "property"],
        "Unknown property " + rule.property + " on " + rule.entity,
      );
    if (typeof rule.value !== typeof field.value)
      return issue([...path, "value"], "Expected " + typeof field.value);
    if (
      typeof field.value !== "number" &&
      rule.operator !== "==" &&
      rule.operator !== "!="
    )
      issue(
        [...path, "operator"],
        "Ordered comparisons require numeric values",
      );
  }
  data.entities.forEach((entity, i) => {
    if (entity.when) check(entity.when, ["entities", i, "when"]);
  });
  data.relationships.forEach((link, i) => {
    const path = ["relationships", i];
    for (const endpoint of ["from", "to"] as const) {
      if (!entities.has(link[endpoint]))
        issue([...path, endpoint], "Unknown entity " + link[endpoint]);
    }
    properties(link.properties, path);
    if (link.when) check(link.when, [...path, "when"]);
  });
});

// Bound nesting before recursive condition parsing. JSON.parse itself accepts deeper data.
export function parseKnowledge(text: string) {
  if (new TextEncoder().encode(text).length > maxKnowledgeBytes)
    throw Error("Knowledge document exceeds 4 MiB");
  const value: unknown = JSON.parse(text);
  function guard(item: unknown, depth: number) {
    if (depth > 64) throw Error("Knowledge document exceeds 64 nesting levels");
    if (item && typeof item === "object")
      for (const child of Object.values(item)) guard(child, depth + 1);
  }
  guard(value, 0);
  return document.parse(value);
}
