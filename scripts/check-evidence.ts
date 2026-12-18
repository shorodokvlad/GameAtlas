import { readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { Evidence, GameKnowledge } from "../src/knowledge/schema.ts";

function checkPointer(value: unknown, pointer: string) {
  for (const token of pointer.split("/").slice(1)) {
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (
      value === null ||
      typeof value !== "object" ||
      !Object.hasOwn(value, key) ||
      (Array.isArray(value) && !/^(0|[1-9]\d*)$/.test(key))
    )
      throw Error("Missing JSON pointer " + pointer);
    value = (value as Record<string, unknown>)[key];
  }
}

export function sourcePath(base: string, file: string) {
  if (file.split("/").some((part) => part.startsWith(".")))
    throw Error("Hidden sources are excluded");
  const path = resolve(base, file);
  if (realpathSync(path) !== path)
    throw Error("Symlink or noncanonical source");
  const info = statSync(path);
  if (!info.isFile() || info.size > 16 * 1024 * 1024)
    throw Error("Expected a source file of at most 16 MiB");
  return path;
}

// The shared parser has already rejected absolute paths and traversal.
// Group citations so a large source is read once and can then be released.
export function checkEvidence(root: string, graph: GameKnowledge) {
  const base = realpathSync(root);
  const files = new Map<string, Evidence[]>();
  for (const record of [...graph.entities, ...graph.relationships]) {
    for (const item of [record, ...(record.properties ?? [])]) {
      for (const ref of item.evidence ?? []) {
        if (!files.has(ref.file)) files.set(ref.file, []);
        files.get(ref.file)!.push(ref);
      }
    }
  }
  for (const [file, refs] of files) {
    try {
      const path = sourcePath(base, file);
      if (!refs.some((r) => r.line !== undefined || r.pointer !== undefined))
        continue;
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        readFileSync(path),
      );
      const lines = text.split(/\r\n?|\n/);
      const count = lines.length - Number(lines.at(-1) === "");
      let parsed: unknown;
      for (const { line, pointer } of refs) {
        if (line !== undefined && line > count)
          throw Error("Missing line " + line);
        if (pointer !== undefined) {
          if (parsed === undefined) parsed = JSON.parse(text);
          checkPointer(parsed, pointer);
        }
      }
    } catch (error) {
      throw Error(file + " / " + String(error));
    }
  }
  return files.size;
}
