import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseKnowledge } from "../src/knowledge/validate.ts";
import {
  baselineInputs,
  compareScenarios,
  evaluateEntityScenario,
  inputKey,
} from "../src/knowledge/scenario.ts";

const workshop = parseKnowledge(
  readFileSync("docs/examples/workshop.json", "utf8"),
);
const rhythm = parseKnowledge(
  readFileSync("docs/examples/rhythm.json", "utf8"),
);

test("Tin Town separates forge tier eligibility from annex price and ownership", () => {
  const before = JSON.stringify(workshop);
  const scenarioA = baselineInputs(workshop);
  const scenarioB = { ...scenarioA, [inputKey("forge", "tier")]: 2 };

  const diff = compareScenarios(workshop, "annex", scenarioA, scenarioB);
  assert.equal(diff.baseline.rules[0].status, "unmet");
  assert.equal(diff.candidate.rules[0].status, "satisfied");
  assert.equal(diff.changedRules.length, 1);
  assert.deepEqual(diff.changedRules[0], {
    ownerKind: "relationship",
    ownerId: "forge-annex",
    ownerLabel: "Forge -> makes available for purchase -> Glass Annex",
    targetEntityId: "annex",
    before: "unmet",
    after: "satisfied",
  });

  // Price remains a separate documented fact and ownership is never claimed.
  assert.equal(diff.candidate.documentedProperties[0].property.name, "price");
  assert.equal(diff.candidate.documentedProperties[0].property.value, 450);
  assert.equal(diff.candidate.documentedProperties[0].property.unit, "tokens");
  assert.match(
    diff.candidate.affordabilityNote,
    /Affordability is not evaluated/,
  );
  assert.match(
    diff.candidate.acquisitionNote,
    /does not claim player ownership/,
  );
  assert.equal(JSON.stringify(workshop), before);
});

test("Encore handles alternative conditions, negation, false, zero and missing inputs", () => {
  const base = baselineInputs(rhythm);
  assert.equal(base[inputKey("mix", "combo")], 0);
  assert.equal(base[inputKey("mix", "muted")], false);

  // Baseline with 0 and false evaluates deterministically with no missing inputs.
  const atBase = evaluateEntityScenario(rhythm, "echo", base);
  assert.equal(atBase.rules[0].status, "unmet");
  assert.equal(atBase.missingInputs.length, 0);
  assert.equal(atBase.rules[1].status, "unconditional");
  assert.equal(atBase.rules[1].relationshipType, "routes signal to");
  assert.equal(atBase.rules[1].confidence, "inferred");

  // Alternative 1: combo >= 12.
  const highCombo = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "combo")]: 12,
  });
  assert.equal(highCombo.rules[0].status, "satisfied");

  // Alternative 2: mode == "practice" while combo remains 0.
  const practiceMode = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "mode")]: "practice",
  });
  assert.equal(practiceMode.rules[0].status, "satisfied");

  // Negation: muted == true blocks Echo even when combo >= 12.
  const muted = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "combo")]: 15,
    [inputKey("mix", "muted")]: true,
  });
  assert.equal(muted.rules[0].status, "unmet");

  // Missing combo when mode is live makes Any and All unknown.
  const missingCombo = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "combo")]: null,
  });
  assert.equal(missingCombo.rules[0].status, "unknown");
  assert.deepEqual(
    missingCombo.missingInputs.map((m) => m.property),
    ["combo"],
  );

  // Missing combo still allows Any to pass when mode == "practice".
  const missingComboPractice = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "combo")]: null,
    [inputKey("mix", "mode")]: "practice",
  });
  assert.equal(missingComboPractice.rules[0].status, "satisfied");

  // Missing muted makes Not unknown even when combo >= 12.
  const missingMuted = evaluateEntityScenario(rhythm, "echo", {
    ...base,
    [inputKey("mix", "combo")]: 15,
    [inputKey("mix", "muted")]: null,
  });
  assert.equal(missingMuted.rules[0].status, "unknown");
  assert.deepEqual(
    missingMuted.missingInputs.map((m) => m.property),
    ["muted"],
  );
});

test("unsupported input types or non-finite numbers produce explicit unknown diagnostics", () => {
  const badType = evaluateEntityScenario(workshop, "annex", {
    [inputKey("forge", "tier")]: "two",
  });
  assert.equal(badType.rules[0].status, "unknown");
  assert.equal(badType.unsupportedRules.length, 1);
  assert.match(badType.unsupportedRules[0].reason, /Unsupported type mismatch/);

  const nonFinite = evaluateEntityScenario(workshop, "annex", {
    [inputKey("forge", "tier")]: Number.NaN,
  });
  assert.equal(nonFinite.rules[0].status, "unknown");
  assert.equal(nonFinite.unsupportedRules.length, 1);
  assert.match(nonFinite.unsupportedRules[0].reason, /non-finite/);
});
