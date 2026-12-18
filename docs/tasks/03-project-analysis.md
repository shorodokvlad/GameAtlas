# Stage 3 — Multi-stage project analysis

## User story

As a game designer, I want my coding agent to investigate one system at a time, show which source files it reviewed and trace how systems affect each other. I need to resume interrupted work without losing a previously validated knowledge document.

## Implementation steps

1. Define a scoped review plan and compute coverage from explicit system checkpoints, including stale reviews and recorded gaps.
2. Identify directed relationships across systems, nested condition references and shared evidence that needs investigation. Preserve conditions and avoid turning possible links into facts.
3. Add local commands to the discovery skill for inspecting progress, recording reviews and checking the final draft. Preserve the v1 knowledge format and validate citations.
4. Package the workflow for Codex and Claude Code. Document the commands, exercise both installations and run the test suite and build.

## Acceptance criteria

- Progress reports identify the next review, reviewed systems and unique planned files. They disclose scope and gaps. No percentage implies that the entire game has been analyzed.
- A new process can resume. Changing a reviewed source or a system's facts invalidates its checkpoint. Cross-system edits require another relationship review.
- A relationship review distinguishes explicit links, conditional dependencies and shared files. Cycles, alternatives and negations remain representable. Neither file proximity nor shared evidence creates a relationship automatically.
- Missing evidence, incomplete reviews and stale checkpoints prevent final approval. Failed checks preserve the previous knowledge document.
- Both installed skills work offline for local checks with no game-specific rules, game execution or background model calls. Test against at least two unrelated synthetic designs.

## Boundaries

Agents interpret gameplay and review evidence. The helper validates files and computes coverage. Dashboard navigation, visualization, continuous synchronization and autonomous model orchestration are separate stages.
