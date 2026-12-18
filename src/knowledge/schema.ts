import { z } from "zod";

export const knowledgeVersion = 1;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const text = z.string().min(1).max(4096).regex(/\S/);
const scalar = z.union([z.boolean(), z.number(), text]);

export const location = {
  file: z
    .string()
    .max(1024)
    .regex(
      /^(?!\.{1,2}(?:\/|$))(?!.*\/\.{1,2}(?:\/|$))[^/\\:\x00-\x1f]+(?:\/[^/\\:\x00-\x1f]+)*$/,
    ),
  line: z.int().positive().optional(),
  pointer: z
    .string()
    .max(2048)
    .regex(/^(?:\/(?:[^~/]|~[01])*)*$/)
    .optional(),
};
const evidence = z
  .discriminatedUnion("confidence", [
    z.strictObject({ ...location, confidence: z.literal("observed") }),
    z.strictObject({
      ...location,
      confidence: z.literal("inferred"),
      reason: text,
    }),
  ])
  .meta({ id: "Evidence" });
const sources = z.array(evidence).min(1);
const property = z
  .strictObject({
    name: text,
    value: scalar,
    unit: text.optional(),
    evidence: sources.optional(),
  })
  .meta({ id: "Property" });

const comparison = z.strictObject({
  entity: id,
  property: text,
  operator: z.enum(["==", "!=", ">", ">=", "<", "<="]),
  value: scalar,
});
export type Condition =
  | z.infer<typeof comparison>
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };
const condition: z.ZodType<Condition> = z
  .lazy(() =>
    z.union([
      comparison,
      z.strictObject({ all: z.array(condition).min(1) }),
      z.strictObject({ any: z.array(condition).min(1) }),
      z.strictObject({ not: condition }),
    ]),
  )
  .meta({ id: "Condition" });

const named = { id, name: text, description: text.optional() };
const system = z.strictObject(named).meta({ id: "System" });
const fact = {
  type: text,
  properties: z.array(property).optional(),
  when: condition.optional(),
  evidence: sources,
};
const entity = z
  .strictObject({ ...named, system: id, ...fact })
  .meta({ id: "Entity" });
const relationship = z
  .strictObject({
    id,
    from: id,
    to: id,
    description: text.optional(),
    ...fact,
  })
  .meta({ id: "Relationship" });

export const knowledgeSchema = z.strictObject({
  version: z.literal(knowledgeVersion),
  project: z.strictObject(named),
  systems: z.array(system).min(1),
  entities: z.array(entity),
  relationships: z.array(relationship),
});
export type GameKnowledge = z.infer<typeof knowledgeSchema>;
export type Entity = z.infer<typeof entity>;
export type Relationship = z.infer<typeof relationship>;
export type Property = z.infer<typeof property>;
export type Evidence = z.infer<typeof evidence>;
export type System = z.infer<typeof system>;

export function jsonSchema() {
  return z.toJSONSchema(knowledgeSchema, {
    target: "draft-2020-12",
    reused: "ref",
  });
}
