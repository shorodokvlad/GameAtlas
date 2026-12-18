import { readFileSync, statSync } from "node:fs";
import {
  parseKnowledge,
  maxKnowledgeBytes,
} from "../src/knowledge/validate.ts";
import { checkEvidence } from "./check-evidence.ts";

import { analyze } from "./project-analysis.ts";

function validateDocument() {
  const file = process.argv[2];
  if (!file || process.argv.length !== 3)
    throw Error("Run from the game root with one candidate JSON path");
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > maxKnowledgeBytes)
    throw Error("Expected a knowledge file of at most 4 MiB");
  const graph = parseKnowledge(readFileSync(file, "utf8"));
  const files = checkEvidence(".", graph);
  console.log(
    "Validated GameAtlas v1 / Systems (" +
      graph.systems.length +
      "), entities (" +
      graph.entities.length +
      "), relationships (" +
      graph.relationships.length +
      "), cited files (" +
      files +
      ")",
  );
}
try {
  if (process.argv[2] === "analyze")
    console.log(JSON.stringify(analyze(".", process.argv.slice(3)), null, 2));
  else validateDocument();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
