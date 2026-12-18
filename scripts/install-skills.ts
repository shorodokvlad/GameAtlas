import { build } from "vite";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const [target, provider = "both", ...extra] = process.argv.slice(2);
if (!target || extra.length || !["codex", "claude", "both"].includes(provider))
  throw Error(
    "Usage: npm run skills:install -- <game-root> [codex|claude|both]",
  );
const root = realpathSync(target);
if (!lstatSync(root).isDirectory())
  throw Error("Choose an existing project directory");
const repo = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repo, path), "utf8");
const name = "gameatlas-discover";
const folders =
  provider === "both"
    ? [".agents", ".claude"]
    : [provider === "codex" ? ".agents" : ".claude"];
const result = await build({
  configFile: false,
  root: repo,
  envFile: false,
  logLevel: "silent",
  build: {
    write: false,
    target: "node22",
    minify: false,
    lib: { entry: join(repo, "scripts/skill-validate.ts"), formats: ["es"] },
    rolldownOptions: { external: [/^node:/] },
  },
});
const output = (Array.isArray(result) ? result : [result]).flatMap((r) =>
  "output" in r ? r.output : [],
);
if (output.length !== 1 || output[0].type !== "chunk")
  throw Error("Expected one standalone validator");
const files = new Map([
  ["SKILL.md", read("skills/" + name + "/SKILL.md")],
  ["references/game-knowledge.v1.json", read("schemas/game-knowledge.v1.json")],
  [
    "references/analysis.md",
    read("skills/" + name + "/references/analysis.md"),
  ],
  ["references/workshop.json", read("docs/examples/workshop.json")],
  ["references/rhythm.json", read("docs/examples/rhythm.json")],
  [
    "scripts/validate.mjs",
    "// SPDX-License-Identifier: AGPL-3.0-only\n" + output[0].code,
  ],
  ["LICENSE", read("LICENSE")],
  ["scripts/ZOD-LICENSE", read("node_modules/zod/LICENSE")],
]);

// Check both trees before writing either one. Never merge into a customized skill.
const pending: string[] = [];
for (const folder of folders) {
  let dest = root;
  for (const part of [folder, "skills", name]) {
    dest = join(dest, part);
    const stat = lstatSync(dest, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory())
      throw Error("Unsafe installation directory " + dest);
  }
  if (lstatSync(dest, { throwIfNoEntry: false })) {
    for (const [rel, content] of files) {
      const path = join(dest, rel);
      if (
        !lstatSync(dirname(path), { throwIfNoEntry: false })?.isDirectory() ||
        !lstatSync(path, { throwIfNoEntry: false })?.isFile() ||
        readFileSync(path, "utf8") !== content
      )
        throw Error(
          "Preserving existing skill. Review or move it first: " + dest,
        );
    }
    console.log("Already installed / " + dest);
  } else pending.push(dest);
}
for (const dest of pending) {
  mkdirSync(dirname(dest), { recursive: true });
  mkdirSync(dest);
  for (const [rel, content] of files) {
    const path = join(dest, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { flag: "wx" });
  }
  console.log("Installed / " + dest);
}
