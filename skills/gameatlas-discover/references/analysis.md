# Multi-stage project analysis

Use this workflow for broad discovery, reviews spanning systems, and resuming analysis. For a read-only request follow the reasoning steps without creating files or recording checkpoints.

Run the installed helper from the game root. In the steps below, replace ANALYZE with the following command and substitute the actual skill directory.

```sh
node "<installed skill directory>/scripts/validate.mjs" analyze
```

## 1. Explore and plan

Read the project entry points, authoritative data and code that consumes it. Trace a representative player action. Identify systems in the project's vocabulary and the smallest useful set of source files for each. Include consumers as well as definitions. Record excluded areas and unresolved questions.

Use `.gameatlas/analysis/` for this review. Never follow symlinks or overwrite another review. If plan.json and draft.json exist, check the project ID and scope and run `ANALYZE status`. Reconcile any changes to the previously published document before continuing. Preserve validated work and resume at the reported next step. Do not silently reuse a different project or scope.

For a new review, copy any existing valid v1 knowledge document to draft.json, keeping unrelated entries. Otherwise seed a v1 draft with project, named systems and empty entities and relationships arrays. Add planned system definitions to the draft before referencing them. In plan.json, use this shape with real project IDs and paths. The example uses synthetic data.

```json
{
  "version": 1,
  "project": "tin-town",
  "scope": "Trace the eligibility and price of the first expansion",
  "systems": [
    {"id": "craft", "files": ["data/tools.json", "scripts/Build.cs"]},
    {"id": "districts", "files": ["data/buildings.json", "scripts/Build.cs"]}
  ],
  "gaps": ["Other districts are outside this review"]
}
```

Use the draft's project ID. Plan each system once. Paths are relative to the game root. Include only relevant, accessible source files. Keep the plan and draft valid JSON at every interruption. Never manually edit coverage.json.

## 2. Review one system at a time

Run `ANALYZE status` for current coverage. For the next pending or stale system, read every planned and cited file for that system, trace the rules as described in SKILL.md, and update the draft. Keep a list of unresolved consumers, missing evidence and blocked work in gaps. Defer references to missing entities until their definitions exist. Do not invent placeholders.

Only after completing that review run `ANALYZE review <system-id>`. This records an attestation tied to the facts and file contents. A system without cited entities cannot be marked reviewed. Correct validation errors, or leave the review pending and report the blocker. Update the plan when you find another relevant system or source. Retain the scope boundary. On interruption, report the review folder and next action.

## 3. Investigate interactions

Read the connections in the status report. Inspect direct links, condition references including their full enclosing expressions, and shared evidence. These are starting points. For each state write, follow its readers, events, callbacks, configuration IDs and resource transfers across system boundaries, even when there is no shared file. Work backwards from gates to the code that can satisfy them.

For each supported interaction, add a directed v1 relationship to the draft with specific evidence and the full condition when relevant. Reuse an existing equivalent relationship. Preserve branches, negations, repeated actions and feedback loops. A shared file or a single condition leaf never proves a causal link. Keep uncertain leads in gaps and explain inferences. Recheck entities and conditions if the new evidence changes them.

Run `ANALYZE status` and revisit any stale systems. When the draft reflects the evidence and every planned system is reviewed, run `ANALYZE links` to attest to this pass, even if it found no links. Do not use the command as a shortcut for the investigation.

## 4. Verify and deliver

Run `ANALYZE finish`. A successful result has finished true and next null. Check that the intended output is unchanged since you started and that the reviewed draft still matches the sources. Follow the candidate validation and replacement procedure in SKILL.md using a copy of the exact reviewed draft. Leave the review folder available for resumption. Never publish partial work when blocked.

Report reviewed and total systems, distinct files, explicit cross-system links, remaining gaps, excluded systems and the output path. Explain which claims are inferred. Completion covers the declared review scope only.
