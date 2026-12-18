import { readFileSync, statSync } from "node:fs";
import { ZodError } from "zod";
import {
  parseKnowledge,
  maxKnowledgeBytes,
} from "../src/knowledge/validate.ts";

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error("Usage: npm run validate:knowledge -- <file.json> ...");
  process.exitCode = 1;
}
for (const path of paths) {
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > maxKnowledgeBytes)
      throw Error("Expected a file of at most 4 MiB");
    const data = parseKnowledge(readFileSync(path, "utf8"));
    console.log(
      path +
        " valid / Systems (" +
        data.systems.length +
        "), entities (" +
        data.entities.length +
        "), relationships (" +
        data.relationships.length +
        ")",
    );
  } catch (error) {
    process.exitCode = 1;
    if (error instanceof ZodError) {
      for (const issue of error.issues.slice(0, 20))
        console.error(
          path +
            " / " +
            (issue.path.join(".") || "document") +
            " / " +
            issue.message,
        );
    } else console.error(path + " / " + String(error));
  }
}
