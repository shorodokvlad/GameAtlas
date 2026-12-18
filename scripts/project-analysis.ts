import { createHash, randomUUID } from "node:crypto";
import {
  lstatSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  location,
  type GameKnowledge,
  type Entity,
  type Relationship,
} from "../src/knowledge/schema.ts";
import {
  parseKnowledge,
  maxKnowledgeBytes,
} from "../src/knowledge/validate.ts";
import { citations, connections } from "../src/knowledge/connections.ts";
import { checkEvidence, sourcePath } from "./check-evidence.ts";

const text = z.string().regex(/\S/);
const planSchema = z.strictObject({
  version: z.literal(1),
  project: text,
  scope: text,
  systems: z
    .array(z.strictObject({ id: text, files: z.array(location.file).min(1) }))
    .min(1),
  gaps: z.array(text),
});
type Plan = z.infer<typeof planSchema>;
const checkpoints = z.object({
  version: z.literal(1),
  project: text,
  systems: z.array(z.object({ id: text, review: z.string().nullable() })),
  linkReview: z.string().nullable(),
  finished: z.boolean(),
});
type Saved = z.infer<typeof checkpoints>;
const digest = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");

function read(path: string) {
  const info = lstatSync(path);
  if (!info.isFile() || info.size > maxKnowledgeBytes)
    throw Error("Expected a regular file up to 4 MiB / " + path);
  return readFileSync(path, "utf8");
}

function snapshot(base: string, graph: GameKnowledge, plan: Plan) {
  const definitions = new Map(graph.systems.map((s) => [s.id, s]));
  const owners = new Map(graph.entities.map((n) => [n.id, n.system]));
  const grouped = new Map<string, (Entity | Relationship)[]>();
  const hashes = new Map<string, string>();
  function fingerprint(file: string) {
    if (!hashes.has(file)) {
      const bytes = readFileSync(sourcePath(base, file));
      hashes.set(file, createHash("sha256").update(bytes).digest("hex"));
    }
    return [file, hashes.get(file)!];
  }
  for (const fact of [...graph.entities, ...graph.relationships]) {
    for (const ref of citations(fact)) fingerprint(ref.file);
    const id = "system" in fact ? fact.system : owners.get(fact.from)!;
    if ("to" in fact && id !== owners.get(fact.to)) continue;
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id)!.push(fact);
  }
  const planned = new Set<string>();
  const systems = plan.systems.map(({ id, files }) => {
    if (!definitions.has(id) || planned.has(id))
      throw Error("Unknown or duplicate planned system " + id);
    planned.add(id);
    const facts = grouped.get(id) ?? [];
    const sources = [
      ...new Set([
        ...files,
        ...facts.flatMap((f) => citations(f).map((c) => c.file)),
      ]),
    ].sort();
    const stamp = digest([
      plan.project,
      plan.scope,
      definitions.get(id),
      facts,
      sources.map(fingerprint),
    ]);
    return {
      id,
      files: sources,
      entities: facts.filter((f) => "system" in f).length,
      stamp,
    };
  });
  return {
    systems,
    outside: [...definitions.keys()].filter((id) => !planned.has(id)),
    stamp: digest([plan, graph, [...hashes]]),
  };
}

export function analyze(root: string, args: string[]) {
  const [action, id] = args;
  if (
    !["status", "review", "links", "finish"].includes(action) ||
    args.length !== (action === "review" ? 2 : 1)
  )
    throw Error("Use analyze status, review <system-id>, links or finish");
  const base = realpathSync(root);
  const dir = join(base, ".gameatlas", "analysis");
  if (realpathSync(dir) !== dir) throw Error("Unsafe analysis directory");
  const plan = planSchema.parse(JSON.parse(read(join(dir, "plan.json"))));
  const graph = parseKnowledge(read(join(dir, "draft.json")));
  const path = join(dir, "coverage.json");
  const prior = lstatSync(path, { throwIfNoEntry: false })
    ? read(path)
    : undefined;
  const saved: Saved =
    prior === undefined
      ? {
          version: 1,
          project: plan.project,
          systems: [],
          linkReview: null,
          finished: false,
        }
      : checkpoints.parse(JSON.parse(prior));
  if (plan.project !== graph.project.id || saved.project !== plan.project)
    throw Error("Analysis project mismatch");
  const current = snapshot(base, graph, plan);
  const reviews = new Map(saved.systems.map((s) => [s.id, s.review]));
  if (action !== "status") checkEvidence(base, graph);
  if (action === "review") {
    const system = current.systems.find((s) => s.id === id);
    if (!system?.entities)
      throw Error("Review needs a planned system with cited entities / " + id);
    reviews.set(id, system.stamp);
  }
  const systems = current.systems.map(({ stamp, ...system }) => {
    const review = reviews.get(system.id) ?? null;
    const status = review === stamp ? "reviewed" : review ? "stale" : "pending";
    return { ...system, status, review };
  });
  const next = systems.find((s) => s.status !== "reviewed");
  const linkReview = action === "links" ? current.stamp : saved.linkReview;
  if (action === "links" && next)
    throw Error("Review system first / " + next.id);
  const linked = !next && linkReview === current.stamp;
  if (action === "finish" && !linked)
    throw Error(
      next
        ? "Review system first / " + next.id
        : "Review cross-system links first",
    );
  const files = new Set(systems.flatMap((s) => s.files));
  const unreviewed = new Set(
    systems.filter((s) => s.status !== "reviewed").flatMap((s) => s.files),
  );
  const finished =
    linked && (action === "finish" || (action === "status" && saved.finished));
  const report = {
    finished,
    version: 1,
    project: plan.project,
    scope: plan.scope,
    gaps: plan.gaps,
    next: next
      ? "review " + next.id
      : !linked
        ? "links"
        : finished
          ? null
          : "finish",
    systems,
    outsideScope: current.outside,
    reviewedSystems: systems.filter((s) => s.status === "reviewed").length,
    totalSystems: systems.length,
    reviewedFiles: files.size - unreviewed.size,
    totalFiles: files.size,
    linkReview,
    linksReviewed: linked,
    connections: connections(graph),
  };
  if (action !== "status") {
    const output = JSON.stringify(report, null, 2) + "\n";
    if (Buffer.byteLength(output) > maxKnowledgeBytes)
      throw Error("Coverage report exceeds 4 MiB");
    const tmp = join(dir, randomUUID() + ".tmp");
    if (
      (lstatSync(path, { throwIfNoEntry: false }) ? read(path) : undefined) !==
      prior
    )
      throw Error("Coverage changed. Run status and retry.");
    writeFileSync(tmp, output, { flag: "wx" });
    renameSync(tmp, path);
  }
  return report;
}
