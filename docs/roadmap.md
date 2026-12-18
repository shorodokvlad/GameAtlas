# GameAtlas roadmap

Stages 1 through 4 delivered the universal knowledge schema, Codex and Claude Code discovery skills, staged analysis with coverage tracking, and the Systems browser. Today the dashboard refreshes published knowledge. An agent still has to investigate gameplay changes and publish updated facts.

The following eight stages are proposed for the first public release. Start with Stage 5. Ship each stage in small, tested commits and update this checklist as its acceptance criteria pass.

| Stage | Deliverable | Depends on |
| --- | --- | --- |
| 5 | Visual progression graph | 4 |
| 6 | Unlock requirements and scenario testing | 5 |
| 7 | Analysis coverage and evidence review | 4 |
| 8 | Project initialization and agent connection | 7 |
| 9 | Incremental discovery and automatic updates | 8 |
| 10 | Design changes and impact review | 5, 9 |
| 11 | Release candidate testing and onboarding | 6, 10 |
| 12 | CI/CD and public release | 11 for publication |

Keep the seven existing workspaces. Put exploration and review inside Design document and reuse Search and Development history. Derive every gameplay concept from project evidence. Test both [Tin Town](examples/workshop.json) and [Encore](examples/rhythm.json) throughout. Keep the dashboard read-only and the viewer usable offline. Only an explicitly initialized external tool or agent may write GameAtlas metadata in a game project.

## Stage 5 - Visual progression graph

- [x] Add a graph view linked to the existing entity selection. Start with the selected entity and its immediate neighbors, then allow expansion, filtering, zoom and reset.
- [x] Show directed relationships and condition references separately. Display group logic, evidence and inference labels. Keep cycles navigable and include isolated entities.
- [x] Provide keyboard navigation and a synchronized text view.

**Done when** a designer can trace Forge to Glass Annex, inspect the tier requirement and find the price separately. Encore's audio routing must remain routing even when drawn with the same graph controls.

## Stage 6 - Unlock requirements and scenario testing

- [ ] Let designers supply temporary property values and compare two scenarios without changing published data.
- [ ] Evaluate comparisons and nested All, Any and Not groups. Explain satisfied, unmet and unknown conditions with their evidence.
- [ ] Separate eligibility, affordability and actual acquisition when the source establishes those distinctions. Show missing inputs and unsupported rules explicitly.

**Done when** changing Forge tier from 1 to 2 changes purchase eligibility without claiming the player owns the annex. Encore tests cover alternative conditions, negation, false, zero and missing inputs. Reset restores the original view.

## Stage 7 - Analysis coverage and evidence review

- [ ] Define a versioned, read-only status report from existing discovery checkpoints. Keep private drafts outside the dashboard and asset catalog.
- [ ] Show reviewed systems, planned files, stale citations, unresolved questions and the latest successful publication. Distinguish incomplete coverage from absent gameplay.
- [ ] Generate a scoped follow-up request for the user's agent, including stable IDs and relevant sources.

**Done when** an interrupted review shows what remains, a changed source marks affected evidence stale and the last valid map stays available. Coverage counts always identify their scope.

## Stage 8 - Project initialization and agent connection

- [ ] Package a distributable CLI with `gameatlas init`, `gameatlas status` and a documented removal path. Preview writes, preserve existing configuration and make repeated initialization safe.
- [ ] Detect installed agent integrations, let the user choose a provider and install the matching discovery workflow. Define the same request and result contract for future integrations.
- [ ] Start initial discovery through an available authorized agent interface. If unavailable, print the exact command to resume. Validate the candidate and citations before atomic publication.

**Done when** a clean checkout can go from initialization to a populated map through either supported agent. Test missing credentials, cancellation and repeated setup. No local model, embedded API key or gameplay edits are required.

## Stage 9 - Incremental discovery and automatic updates

- [ ] Build a source-to-fact index and track file fingerprints. Detect changes, additions, deletions and renames. Ignore generated output and prevent update loops.
- [ ] Queue affected systems and dependent links for review. Explain wider rescans when new or ambiguous sources cannot be scoped safely.
- [ ] Provide opt-in watch mode with pause, retry and stop. Coalesce bursts, serialize writes and reject results based on outdated inputs. Queue pending work when the agent is unavailable.
- [ ] Merge by stable ID, validate the full result and publish atomically. Refresh the viewer while preserving valid selections.

**Done when** a single rule edit updates its evidence and dependent views while unrelated records remain unchanged. Simulate an interrupted run, overlapping edits and a deleted source. Each must preserve a usable last-known-good document.

## Stage 10 - Design changes and impact review

- [ ] Compare validated snapshots by stable ID in Development history. Separate gameplay changes from renamed labels and citation-only edits.
- [ ] Show before and after values, affected conditions and linked entities. Label potential downstream effects as estimates.
- [ ] Link results to the graph and evidence. Allow an explicit local export of the selected comparison.

**Done when** a designer can answer what changed, which requirements depend on it and where the evidence lives. A reordered JSON file produces no gameplay changes.

## Stage 11 - Release candidate testing and onboarding

- [ ] Walk through installation, discovery, graph exploration, one scoped edit and recovery on fresh browser and macOS setups. Document differences in permissions and refresh behavior.
- [ ] Test Unity, Godot and Unreal fixtures within documented engine support. Add large graphs, duplicate names, malformed files, keyboard use and narrow layouts. Measure load time and responsiveness against recorded fixtures.
- [ ] Verify project isolation, offline viewing, migration and removal. Publish a quickstart, compatibility table, troubleshooting guide and sample walkthrough using synthetic content only.

**Done when** a new tester can reproduce the walkthrough from a clean installation, recover from failed discovery and remove the integration without losing game files or manual notes. Record the platform matrix and outstanding limitations.

## Stage 12 - CI/CD and public release

Start pull request automation alongside Stage 5 so every later stage benefits. Reserve publication for the approved release candidate.

- [ ] Run locked installs, formatting, schema consistency, unit tests, production builds and browser tests on pull requests. Add macOS Rust checks, desktop builds and CLI and skill installation smoke tests. Keep signing and publishing secrets unavailable to pull requests.
- [ ] Build a versioned release candidate from a reviewed commit. Package the browser distribution, macOS app, CLI and agent skills. Verify dependency licenses, AGPL source availability, artifact contents, checksums and installation instructions.
- [ ] Rehearse a private draft release. Verify macOS signing and notarization with appropriate release credentials before advertising a notarized download. Identify any unavailable distribution channel explicitly.
- [ ] Require maintainer approval before publishing a version tag, downloads or registry packages. Publish matching source, release notes, checksums, compatibility information, known limitations and rollback instructions.
- [ ] Smoke-test public downloads on clean systems. Verify the previous release remains accessible and document how to withdraw a faulty build.

**Done when** a failed check blocks promotion, an approved release installs from its public artifacts and a user can initialize a sample project, inspect its map and observe a verified incremental update.
