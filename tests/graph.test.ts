import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseKnowledge } from "../src/knowledge/validate.ts";
import { buildProgressionGraph } from "../src/knowledge/graph.ts";
import { demoKnowledge } from "../src/demoKnowledge.ts";

const workshop = parseKnowledge(
  readFileSync("docs/examples/workshop.json", "utf8"),
);
const rhythm = parseKnowledge(
  readFileSync("docs/examples/rhythm.json", "utf8"),
);

test("Tin Town separates relationship, tier condition and annex price", () => {
  const fromForge = buildProgressionGraph(workshop, { focusId: "forge" });
  assert.equal(fromForge.focusId, "forge");
  assert.deepEqual(
    fromForge.nodes.map((n) => n.entity.id),
    ["forge", "annex"],
  );
  const forgeNode = fromForge.nodes.find((n) => n.entity.id === "forge")!;
  const annexNode = fromForge.nodes.find((n) => n.entity.id === "annex")!;
  assert.ok(forgeNode.x < annexNode.x);
  assert.deepEqual(annexNode.entity.properties, [
    {
      name: "price",
      value: 450,
      unit: "tokens",
      evidence: [
        {
          file: "data/buildings.json",
          pointer: "/annex/price",
          confidence: "observed",
        },
      ],
    },
  ]);

  assert.equal(fromForge.edges.length, 2);
  const rel = fromForge.edges.find((e) => e.kind === "relationship")!;
  const cond = fromForge.edges.find((e) => e.kind === "condition")!;
  assert.equal(rel.label, "makes available for purchase");
  assert.equal(rel.confidence, "observed");
  assert.equal(rel.totalLanes, 2);
  assert.notEqual(rel.lane, cond.lane);
  assert.equal(cond.relationshipId, "forge-annex");
  assert.equal(cond.label, "tier >= 2");
  assert.equal(cond.condition?.comparisons[0]?.value, 2);

  // Focusing the target still places its prerequisite to the left.
  const fromAnnex = buildProgressionGraph(workshop, { focusId: "annex" });
  const left = fromAnnex.nodes.find((n) => n.entity.id === "forge")!;
  const right = fromAnnex.nodes.find((n) => n.entity.id === "annex")!;
  assert.ok(left.x < right.x);
});

test("Encore preserves inferred audio routing separately from nested conditions", () => {
  const graph = buildProgressionGraph(rhythm, { focusId: "mix" });
  assert.equal(graph.edges.length, 2);

  const routing = graph.edges.find((e) => e.kind === "relationship")!;
  assert.equal(routing.label, "routes signal to");
  assert.equal(routing.confidence, "inferred");
  assert.equal(routing.properties[0]?.name, "delay");
  assert.equal(routing.properties[0]?.value, 120);
  assert.equal(routing.properties[0]?.unit, "ms");

  const rule = graph.edges.find((e) => e.kind === "condition")!;
  assert.deepEqual(rule.condition?.logicTags, ["All", "Any", "Not"]);
  assert.equal(rule.condition?.comparisons.length, 3);
  assert.equal(rule.confidence, "observed");

  const inferredOnly = buildProgressionGraph(rhythm, {
    focusId: "mix",
    confidence: "inferred",
  });
  assert.deepEqual(
    inferredOnly.edges.map((e) => e.id),
    ["rel:mix-echo"],
  );
});

test("cycles, self-loops and isolated entities remain navigable and bounded", () => {
  const cyclic = parseKnowledge(
    JSON.stringify({
      version: 1,
      project: { id: "loop-test", name: "Loop Test" },
      systems: [{ id: "core", name: "Core" }],
      entities: [
        {
          id: "a",
          name: "Alpha",
          type: "Node",
          system: "core",
          evidence: [{ file: "loop.txt", line: 1, confidence: "observed" }],
        },
        {
          id: "b",
          name: "Beta",
          type: "Node",
          system: "core",
          evidence: [{ file: "loop.txt", line: 2, confidence: "observed" }],
        },
        {
          id: "c",
          name: "Gamma",
          type: "Node",
          system: "core",
          evidence: [{ file: "loop.txt", line: 3, confidence: "observed" }],
        },
        {
          id: "iso",
          name: "Lonely",
          type: "Node",
          system: "core",
          evidence: [{ file: "loop.txt", line: 4, confidence: "observed" }],
        },
      ],
      relationships: [
        {
          id: "ab",
          from: "a",
          to: "b",
          type: "feeds",
          evidence: [{ file: "loop.txt", line: 5, confidence: "observed" }],
        },
        {
          id: "ba",
          from: "b",
          to: "a",
          type: "returns",
          evidence: [{ file: "loop.txt", line: 6, confidence: "observed" }],
        },
        {
          id: "aa",
          from: "a",
          to: "a",
          type: "ticks",
          evidence: [{ file: "loop.txt", line: 7, confidence: "observed" }],
        },
        {
          id: "bc",
          from: "b",
          to: "c",
          type: "spawns",
          evidence: [{ file: "loop.txt", line: 8, confidence: "observed" }],
        },
      ],
    }),
  );

  const atA = buildProgressionGraph(cyclic, { focusId: "a", depth: 1 });
  assert.deepEqual(atA.nodes.map((n) => n.entity.id).sort(), ["a", "b"]);
  assert.equal(atA.edges.length, 3);
  assert.ok(atA.edges.every((e) => e.cycle));
  const ab = atA.edges.find((e) => e.relationshipId === "ab")!;
  const ba = atA.edges.find((e) => e.relationshipId === "ba")!;
  assert.equal(ab.totalLanes, 2);
  assert.notEqual(ab.lane, ba.lane);
  assert.equal(
    atA.nodes.find((n) => n.entity.id === "b")!.hasHiddenNeighbors,
    true,
  );

  const expanded = buildProgressionGraph(cyclic, {
    focusId: "a",
    depth: 1,
    expandedIds: new Set(["b"]),
  });
  assert.ok(expanded.nodes.some((n) => n.entity.id === "c"));
  assert.deepEqual(expanded.isolatedIds, ["iso"]);

  const isolated = buildProgressionGraph(cyclic, { focusId: "iso" });
  assert.equal(isolated.nodes.length, 1);
  assert.equal(isolated.nodes[0].isolated, true);
  assert.equal(isolated.edges.length, 0);
  assert.equal(isolated.hasMore, true);

  const full = buildProgressionGraph(cyclic, { focusId: "a", showAll: true });
  assert.equal(full.nodes.length, 4);
});

test("depth expansion and edge or system filters scope the Emberfall demo", () => {
  const depth1 = buildProgressionGraph(demoKnowledge, {
    focusId: "keep",
    depth: 1,
  });
  assert.deepEqual(depth1.nodes.map((n) => n.entity.id).sort(), [
    "coins",
    "keep",
    "key",
  ]);

  const depth2 = buildProgressionGraph(demoKnowledge, {
    focusId: "keep",
    depth: 2,
  });
  assert.ok(depth2.nodes.some((n) => n.entity.id === "potion"));
  assert.ok(depth2.nodes.some((n) => n.entity.id === "loot"));
  assert.equal(
    depth2.nodes.some((n) => n.entity.id === "crystals"),
    false,
  );
  assert.deepEqual(depth2.isolatedIds, ["crystals"]);

  const questsOnly = buildProgressionGraph(demoKnowledge, {
    focusId: "keep",
    depth: 1,
    systemId: "quests",
  });
  assert.deepEqual(questsOnly.nodes.map((n) => n.entity.id).sort(), [
    "keep",
    "key",
  ]);

  const condsOnly = buildProgressionGraph(workshop, {
    focusId: "forge",
    edgeFilter: "conditions",
  });
  assert.deepEqual(
    condsOnly.edges.map((e) => e.kind),
    ["condition"],
  );
});
