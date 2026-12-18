import { writeFileSync } from "node:fs";
import { format } from "prettier";
import { jsonSchema, knowledgeVersion } from "../src/knowledge/schema.ts";

writeFileSync(
  new URL(
    "../schemas/game-knowledge.v" + knowledgeVersion + ".json",
    import.meta.url,
  ),
  await format(JSON.stringify(jsonSchema()), { parser: "json" }),
);
