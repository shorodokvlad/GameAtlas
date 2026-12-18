# GameAtlas user guide

[Back to GameAtlas](../README.md)

## macOS desktop app

Build on macOS with Rust, Xcode Command Line Tools, Node.js 22.18+ and npm installed.

```sh
npm ci
npm run desktop
open src-tauri/target/release/bundle/macos/GameAtlas.app
```

The app embeds the frontend and runs without a development server. This build is for local use. It has no Developer ID signature or Apple notarization.

Select a trusted game project root with **Open project**. The app remembers your recent folders and opens the last selection on launch. Choose another project from the header. If a folder moves, select its new location. The watcher monitors Assets for Unity and the project root for Godot and Unreal, coalescing changes about every 700 ms. The periodic refresh remains a fallback. Symlinks are skipped.

In Unity projects, under **Development history**, use **Snapshots** for manual captures or **Git commits** for the most recent 20 first-parent commits affecting Assets. The app checks local history every 20 seconds using /usr/bin/git. It does not fetch, switch branches, stage or commit changes. The initial scan may take time on large projects. Projects without Git can still use snapshots.

Recent paths, snapshot metadata and cached Git history are stored per user under `~/Library/Application Support/dev.gameatlas.desktop/`. Project history is keyed by absolute folder path. Treat this local data as private. Imported timelines remain temporary.

Run `cargo test --release --manifest-path src-tauri/Cargo.toml` to test the native watcher, path restrictions, reopening and Git access.

## Run in a browser

Use Node.js 22.18+ and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Try the built-in Emberfall sample by choosing **Ash Knight.png** in Library. In the inspector, follow **Used by** to **Ash Knight.prefab**, then **Forest.unity**. The sample is synthetic and generated in memory.

Choose **Open project** and select the project root listed under [engine support](#engine-support). Search by relative path, filter by type and select a card for its direct references.

## Engine support

Select the project folder itself. GameAtlas checks for a root-level Godot descriptor first, then an Unreal descriptor, then Unity's Assets folder. The sidebar shows the detected engine and the version when available. Godot's version comes from the features list. Unreal displays the descriptor's engine association.

| Engine | Select the folder containing | What GameAtlas reads |
| --- | --- | --- |
| Unity | `Assets/` | Asset files, GUID metadata, supported serialized references and ProjectSettings/ProjectVersion.txt |
| Godot | `project.godot` | Recognized scene, resource, script, shader, media, model, font and translation files |
| Unreal | A `.uproject` file | Content and Source files, including maps, binary packages and C++ source |

Search, Overview, Library, Production, Design document and manual snapshots work across engines. Non-Unity projects use relative paths for asset identity. Renames can break saved links. The Editor bridge and automatic Git history are available for Unity projects on macOS.

### Godot

![Godot project in Library](godot.png)

Choose Scripts in Library and select a GDScript file to see its declarations. The inspector follows external resource paths in text scenes and resources, plus literal GDScript load, preload and quoted extends paths.

The scanner reads text files up to 8 MiB. It recognizes common single-line declarations and skips comments and quoted text. Dynamic paths, UID-only links, binary resources and runtime behavior can leave gaps. Hidden directories and generated folders named node_modules, build, dist, bin or obj are excluded.

### Unreal

Open **Library** and filter by Scenes for .umap files or Scripts for C++ files. The index lists .uasset files under Other. Package contents and binary references are unavailable. GameAtlas does not launch the editor.

### Adding an engine

Define root detection, allowed paths, type mapping and text parsing in [engines.ts](../src/engines.ts). The shared [indexer](../src/indexer.ts) caches parsed evidence and rebuilds reverse links. Unity retains its GUID resolution pass. Mirror supported paths in the [desktop reader](../src-tauri/src/main.rs) and add synthetic fixtures for both picker modes, excluded paths, missing references and refresh behavior.

## Privacy and refresh

In browser mode, project data stays in memory. GameAtlas reads files without editing them or uploading project contents. Reloading returns to the demo. No Unity plugin or account is required.

Browsers with the directory picker API check for changes every 15 seconds while the tab is visible. This enumerates files again and reuses parsed references by size and modification time. Use Refresh to force a fresh scan. On browsers with only folder input support, Refresh asks you to select the folder again.

## Unity indexing scope

- The index covers non-hidden files under Assets and reads ProjectSettings/ProjectVersion.txt for the Unity version.
- Links come from GUIDs in Unity metadata and supported serialized text formats. Binary data, files over 8 MiB for reference parsing, runtime loads and code-generated relationships can leave gaps. An unresolved reference may point into a package. A zero count does not prove an asset is safe to delete.
- Common browser image formats have previews. Other assets use type icons.

## Library

Select an asset type, then search by file name or relative path. Switch between Grid and List to adjust the preview size. Select an asset to see its path, size and direct links. **Used by** lists files referencing the selection. **References** shows the files it uses. Select a link to inspect the other file.

Choose **Create task** to open a Production task with the selected asset attached. Use favorites, tags and collections to make assets easier to find in [Search](#project-search).

## Development history

![Emberfall development timeline](history.png)

Open **Development history** to explore three synthetic Emberfall revisions. Select a timeline entry and choose an older baseline under **Compare against**. Filter by category, scene or change type. Click a change type again to clear it.

### Committed changes

Run this command from GameAtlas with a trusted Unity project path and a recent Git installation supporting --no-lazy-fetch.

```sh
npm run history -- "/path/to/Unity project"
```

Choose **Import history** and select the printed .gameatlas.json file. The command reads the last 20 first-parent commits affecting Assets on the current branch. It reads local Git trees and blobs without checking out another revision. Large projects can take time to scan. Rerun the command to include new commits.

Exports contain commit subjects, identifiers, timestamps, asset paths, categories, file fingerprints and scene membership. Keep them private if those details are sensitive. Generated exports are ignored by Git. They contain metadata only and cannot restore project files.

### Local changes

Use **Capture snapshot** after the project scan completes. For a live folder, refresh before capturing if changes are recent. Manual snapshots compare file sizes, modification times, GUIDs and indexed references. Touching a file can register a change and edits preserving all these signals can be missed. Git comparisons use blob IDs for each asset and its metadata.

**Export** saves the current timeline. In browser mode, export before reloading or switching projects. Imported timelines are read-only and separate from the current session. **Return to project** restores the session timeline.

### Reading comparisons

- Added and removed refer to paths. Moving a file counts as a removal and an addition.
- Reclassified indicates a change in category or scene membership without a file fingerprint change.
- Location filters include files associated with that scene in either version. Category uses the newer classification for retained files. Counts measure changed files, not gameplay completion.

## Design document

![Editing the Ash Knight profile in GameAtlas](design.png)

Open **Design document** to browse the current catalog. Write the game's premise in **Project overview**, then search for a character, enemy, item, location or system. Follow the links below a profile to inspect related entries. The source path opens the asset in Library.

- Descriptions and development notes are plain text. Set implementation status manually. The progress bar counts entries marked Implemented or Verified across the whole catalog.
- Rescans regenerate the catalog and relationships. Edits follow unique Unity GUIDs, falling back to the relative asset path for absent or duplicate GUIDs. Removed entries disappear from the document. Their notes can return if the same identifier reappears.
- Desktop edits are stored locally in the app's webview storage by absolute project path. The demo has its own local storage. Browser-selected project edits last only for the open session. Export before reloading or switching projects.
- **Export Markdown** includes the project overview and every current profile regardless of search or status filters. Development notes are excluded unless you tick **Include development notes**. Review relative paths and descriptions before sharing the file. The Markdown file is a readable export and cannot restore editor state.

## Project search

Choose **Search** in the sidebar or press **Cmd+K** on Mac or **Ctrl+K** on Windows and Linux. Start with `knight` in Emberfall to see the same character across assets and tasks. Use the up and down arrows in the search field and press Enter to open a result. Escape closes the dialog. Choose **Commands** to find a workspace by name.

![Emberfall search results across assets and tasks](search.png)

Search matches all words in any order, ignoring case. It checks indexed asset paths, types, categories, GUIDs and GDScript declaration names, along with tasks, milestones, written design entries and development notes. It does not scan arbitrary source code or binary file contents. Results stay on the device. Exact titles and title prefixes appear first.

### Organizing assets

1. Open a file in Library and expand **Organize asset** in the inspector. Use **Favorite** or the star beside a search result to mark a file.
2. Enter comma-separated tags and collection names, then select **Save labels**. Names are trimmed, lowercased and deduplicated. A file can belong to several collections. Edit the list to remove a label.
3. In Search, combine file type, inferred category, reference status, tag, collection and favorites. These filters apply to assets only. **No incoming** means no indexed file links to that asset. Runtime use may still exist.
4. Expand **Save search and manage labels**, enter a name and choose **Save search**. Select the saved name to rerun it against the current index. Reusing the same name updates the filters. The adjacent remove button deletes only that saved search.

The Mac app saves organization data separately for each project path. The demo has its own local storage. Browser-selected folders keep data in memory. Use **Export organization** for a JSON backup before closing the tab. **Import organization** asks before replacing labels, favorites and saved searches in the open folder. Check the project before importing. The backup can contain relative paths, labels and private search terms.

A unique Unity GUID keeps labels attached when a file moves. Godot, Unreal and assets without unique GUIDs use relative paths. Reopening a project at a different root uses a separate storage location.

## Overview

![Emberfall health score, milestones and interactive file changes](overview.png)

Open **Overview** from the sidebar. The summary cards show the health score, task progress, assets and scripts. Select the score to see its calculation. Asset totals include scripts. Sizes are source file sizes on disk. Task progress counts completed tasks across the whole plan.

Choose **Customize** to hide or show widgets. Use the arrow buttons to reorder visible widgets. **Restore defaults** brings back all five. Layout preferences are shared across projects on this device and saved separately in the browser and Mac app.

### Health score

The score starts at 100 and measures scan findings and scheduling risk. It cannot certify release readiness. Open **How health is scored** for the current deductions.

| Finding | Points deducted per finding | Maximum deduction |
| --- | ---: | ---: |
| Unresolved reference | 5 | 40 |
| Scan warning | 2 | 20 |
| Overdue unfinished task | 5 | 25 |
| Past-due unreleased milestone | 5 | 15 |

Deadlines use the local calendar. A task due today becomes overdue tomorrow. Projects without indexed assets, unreadable plans and Unreal inventories show N/A. A score of 100 only means the available checks found no deductions.

### Working with widgets

- **Milestones** shows the first five releases, prioritizing unreleased work by target date. Open Production to edit tasks and deadlines.
- **Activity** compares up to 12 adjacent pairs of snapshots or commits. Select a bar to see up to four changed files. Use Development history for the complete comparison. Capture a snapshot there to compare the current files with a baseline. Git activity requires two indexed commits in a desktop Unity project.
- **Needs attention** lists unresolved links, late work and scan warnings. Select a row to inspect the file or open the relevant workspace.
- **Asset types** filters the library by file category.
- **Projects** shows engine, asset and script totals from the last scan. Select a project to reopen it. The Mac app remembers totals and the scan time locally by project path. Only the active project refreshes automatically.

In the browser, up to six recently opened folders, including the demo, stay in memory in the current tab. Each folder selection has its own session, even when names match. Select a recent entry to return to its session. A folder selected through a file input retains the original snapshot. Reselect it for fresh files. Export work before switching, evicting an older entry or reloading the tab.

## Production

![Emberfall production board with deadlines, priorities and linked Unity assets](production.png)

Open **Production** to see deadlines, feature progress, release targets and project inventory. The Emberfall demo includes sample work. Your own project starts with an empty plan.

1. Choose **New milestone**. Give it a name, release version and target date. Open **View tasks** to work within that milestone.
2. Choose **New task** or use **Create task** in the asset inspector. Add a description, feature, priority, due date and optional asset. Use the same feature name to group related work.
3. Drag cards between Backlog, In progress, Review and Done. You can also open a card and change **Status** with the keyboard. Each column sorts by priority, then earliest deadline. A task becomes overdue after the due date in your local time zone.
4. Click a linked asset to open it in the library. Links follow unique Unity GUIDs across renames. Assets without a unique GUID use their relative path. Reconnect missing links in the task editor.
5. Check **Overview** for feature completion. Progress counts Done tasks out of all assigned tasks. Design document statuses remain independent. Choose a feature to filter the board.
6. In **Milestones**, choose **Mark released** once the milestone has tasks and all are Done. Adding unfinished work, reopening a task or emptying a release clears its released status. Deleting a milestone keeps the tasks as unscheduled work. Release status is local planning data and never publishes a build or creates Git tags.

The Mac app saves plans locally by project path. The demo has separate local storage. In a browser-selected project, use **Export plan** before reloading or switching folders. Reopen the project, choose **Import plan**, check the counts and confirm replacement. The browser checks the project folder name. Verify the correct project when two folders have the same name. Exported JSON contains task descriptions and relative asset paths. Keep private plans out of public repositories.

## Unity Editor

The optional [Editor package](../unity/README.md) connects Unity 6000.7 or later to the **macOS desktop app**. The browser continues to use the file scanner. Only install this package in projects where you intend to enable the bridge. It runs in the Editor and is excluded from player builds.

![Unity Editor view with a simulated Forest hierarchy and an Actor component showing a broken reference](unity.png)

### Connect a project

1. Open a trusted project in Unity. In Package Manager, choose **Install package from disk** and select [unity/package.json](../unity/package.json) from this checkout. Unity records a local package dependency, so keep the package directory available.
2. Open the same project root in GameAtlas for Mac. Choose **Unity Editor** in the sidebar.
3. In Unity, turn on **Tools > GameAtlas > Live connection**. It starts disabled each Editor session. Allow a few seconds for the first snapshot.
4. Search the hierarchy by object, scene or component name. Inactive objects remain visible. Inspect a component or choose **Issues** to filter missing scripts and broken object references.
5. Choose **Select in Unity** on a scene object or in the GameAtlas library inspector. Unity selects and highlights the target. For a ScriptableObject, choose its asset in Unity and click its path above the GameAtlas hierarchy to see its fields.

### Scope and privacy

- The bridge observes loaded scenes and the selected ScriptableObject under Assets. It does not open other scenes, change fields or save your project. Snapshots update after Editor change events and can pause during compilation. Selecting an asset in Unity can trigger normal Editor selection callbacks.
- Only visible serialized fields are inspected. Supported values include numbers, booleans, enum values, strings and object references. Empty optional references are allowed. A missing object with a retained Unity entity ID is flagged. Unity may discard invalid IDs, so a clean view cannot guarantee complete coverage.
- Each snapshot is limited to 1,500 GameObjects, 80 hierarchy levels and 16,000 fields. Each component inspects at most 96 properties and keeps up to 32 supported fields. String values are capped at 160 characters. The desktop reader rejects snapshots over 16 MiB.
- While enabled, the bridge exchanges local JSON under `~/Library/Application Support/dev.gameatlas.desktop/bridge/` in a folder keyed by the project path. Names and serialized values may contain private information. No network listener is opened. Disable **Live connection** to stop requests and remove current exchange files. An abnormal shutdown can leave stale data on disk. GameAtlas stops displaying data after the heartbeat expires.
- If the connection drops, verify both apps use the same project path, finish compilation and toggle the connection again. A hierarchy change can invalidate a pending selection. Select the object again from the refreshed list.

### Test the package

Run `npm run test:unity` on a Mac with a licensed Unity Editor. Set `UNITY_EDITOR` to override the default 6000.7.0f1 executable path. The command creates a disposable project under /private/tmp and prints its location. Its fixture intentionally creates broken references to verify diagnostics. The project and smoke.log remain there for inspection. Keep these fixtures out of your game.

Run `CHROME=chrome UNITY_PREVIEW=docs/unity.png npx playwright test tests/unity.spec.ts` to regenerate the simulated connection screenshot. The Playwright test exercises the frontend separately from the native and Unity tests.

## Systems and entities

Open **Design document** and choose **Systems**. In the demo, select **Coins** and follow **Buy potion** to see how trading affects inventory. Select a source path to inspect the script in Library.

GameAtlas reads the project's published `.gameatlas/knowledge.json` separately from the asset catalog. Live folders pick up changes on refresh. Reopen a folder selected through a one-time upload. Run the [discovery skill](#discovery-skills) to create or revise the file. Refreshing the dashboard does not run an agent.

- Select a system to narrow the list, then search names, descriptions, types or IDs. The type filter uses the project's own vocabulary.
- Select an entity to inspect values, units and conditions. Follow a linked entity in a condition or relationship to switch systems and clear filters. Incoming and outgoing arrows preserve the direction of each rule.
- Check **observed** citations against the listed file and line or JSON pointer. An **inferred** citation includes the agent's reasoning. Only indexed project files open in Library.
- Choose **Open knowledge file** to preview a separate JSON snapshot such as [Tin Town](examples/workshop.json) or [Encore](examples/rhythm.json). Snapshot citations stay plain text. **Return to project** restores the project document. Neither action writes to the project.

![Emberfall progression graph showing Coins and linked trading and quest nodes](graph.png)

- Switch to **Progression graph** (or choose **Open in graph** from an entity) to inspect the selected entity and its immediate neighbors. Expand depth one hop at a time, show all entities including isolated nodes, filter by link type, system or evidence confidence, and zoom, pan or reset the canvas.
- Directed relationships appear as solid arrows and condition references as dashed arrows with `All`, `Any` and `Not` group logic and `observed` or `inferred` labels. Cycles remain navigable without duplicating layout nodes.
- Use `Tab` and the arrow keys on the canvas (`Enter` to focus, `E` to expand, `+` / `-` to zoom, `0` to reset) or inspect the synchronized text view beside the graph.
- Switch to **Scenario tester** (or choose **Test scenarios** from an entity) to supply temporary values for Scenario A and Scenario B without editing `.gameatlas/knowledge.json`. Nested `All`, `Any` and `Not` groups evaluate using three-valued logic (`Satisfied`, `Unmet`, `Unknown`) and list missing inputs or unsupported comparisons explicitly. Rule eligibility, documented costs and player acquisition remain separate unless the source connects them. Choose **Reset scenarios** to restore documented baselines.

In Tin Town, **Forge** makes **Glass Annex** available for purchase at tier 2. The price is 450 tokens. These are separate facts. Scenario testing shows how tier 2 satisfies purchase eligibility without evaluating affordability or claiming the player owns the annex.

## Game knowledge format

Version 1 defines a single JSON document per project. The Systems browser validates it before display.

Try the two synthetic examples from the GameAtlas checkout after installing dependencies.

```sh
npm run validate:knowledge -- docs/examples/workshop.json docs/examples/rhythm.json
```

The command reads each file independently and exits with a nonzero status if any fail. It accepts documents up to 4 MiB with at most 64 nesting levels. It checks structure and internal consistency. It cannot verify whether a cited file exists, whether a rule matches the code or whether the game behaves as described.

### Reading a document

- **Project and systems** give the game and its groups stable IDs and display names. Version 1 requires at least one system. IDs are case-sensitive and unique within each collection across the project. Use up to 128 ASCII letters, digits, underscores, periods, colons or hyphens, beginning with a letter or digit. Keep IDs stable across display name changes.
- **Entities** belong to a system by ID. The project supplies each entity’s type. **Relationships** connect entity IDs from source to target, including across systems. Their types describe the direction. Feedback loops and forward references are allowed.
- **Properties** on entities and relationships have a unique name within their owner, a string, finite number or boolean value, and an optional unit. A value represents a documented fact or initial state. For runtime state, document the starting value in the source and explain its meaning in the description.
- **Conditions** in `when` describe when an entity applies or a relationship holds. A comparison names an entity, one of its declared properties, an operator and a value of the same type. Use `==` and `!=` for all types. Only numbers support `<`, `<=`, `>` and `>=`. Use the referenced property's unit. Combine conditions with nonempty `all` or `any` arrays and negate one condition with `not`. The validator checks the rule without evaluating it against a save.
- **Evidence** is required for every entity and relationship. Properties inherit their owner's evidence unless they supply their own. Cite a project-relative file with forward slashes and optionally a one-based line or JSON Pointer. Use `observed` for a fact directly present in the source. Use `inferred` with a reason when interpreting indirect evidence. Neither label implies gameplay verification.

In [Tin Town](examples/workshop.json), upgrading the forge to tier 2 makes the annex available for purchase. The 450-token price is a separate fact. In [Encore](examples/rhythm.json), an effect requires a sufficient combo or practice mode, and muting suppresses it in either case. Both files use the same schema.

### Maintaining the contract

Edit [the TypeScript model](../src/knowledge/schema.ts) and run `npm run schema` to regenerate the [Draft 2020-12 JSON Schema](../schemas/game-knowledge.v1.json). Use [parseKnowledge](../src/knowledge/validate.ts) for full validation. JSON Schema alone checks the structure. The parser also rejects duplicate IDs, missing targets and incompatible comparisons. Run `npm test` to check the published schema against the source and exercise both examples. Introduce a new version for breaking changes.

## Discovery skills

Use your coding agent to map implemented rules into [GameAtlas v1](#game-knowledge-format). The two providers share [one discovery workflow](../skills/gameatlas-discover/SKILL.md). View the result in [Systems](#systems-and-entities).

### Install in a game project

From this checkout with Node.js 22.18 or newer and dependencies installed via `npm ci`, pass the existing game root explicitly.

```sh
npm run skills:install -- "/path/to/game"
```

Append `codex` or `claude` to install only one provider. The default installs both project-local packages.

| Agent | Project directory | Invocation |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `.agents/skills/gameatlas-discover/` | `$gameatlas-discover` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/gameatlas-discover/` | `/gameatlas-discover` |

The installer writes only the skill packages. It does not launch a model, modify game logic or create a knowledge document. Each copy includes the schema, synthetic examples, licenses and a standalone validator. The game needs no npm dependencies. Reinstalling identical packages is safe. If a package differs, review it and move it aside before reinstalling. To uninstall, remove only the installed skill directories. Keep your knowledge document separately.

### Ask a design question

Start a new session at the game root. For example, in Codex use

```text
$gameatlas-discover Map the first major upgrade. Trace eligibility, payment and activation.
Save the validated knowledge document and report which sources establish each rule.
```

For Claude Code try

```text
/gameatlas-discover Discover the core player loop and save the knowledge document.
Include alternate outcomes, explain inferences and flag missing evidence.
```

For a read-only review, explicitly ask for an explanation without writing files. Agents follow their own access and privacy settings. Review those settings before providing private source context.

### Verify the result

The skill targets `.gameatlas/knowledge.json` in the game root. It instructs the agent to validate a temporary candidate before replacing that file. Review the diff and the agent's coverage report. Refresh a specific system by invoking the skill again with that scope. There is no background watcher.

To recheck a file independently from the game root, use the installed provider's validator.

```sh
node .agents/skills/gameatlas-discover/scripts/validate.mjs .gameatlas/knowledge.json
```

For Claude Code substitute `.claude` for `.agents`. The validator runs locally and checks the schema, cross-references, source paths, line ranges and JSON Pointers. Evidence files must be regular files inside the project, at most 16 MiB each, outside hidden folders and accessible without symlinks. Line and pointer checks require UTF-8. A valid location cannot prove that the interpretation is correct or that a feature works in gameplay.

### Multi-stage project analysis

Install the current skill as described above. If you have an older copy, move that skill directory aside before reinstalling. Leave your existing knowledge document in place. Ask Codex to run a scoped review, for example

```text
$gameatlas-discover Map the main progression path and the systems that affect it.
Review one system at a time, trace cross-system effects and report coverage.
Resume existing work if the project and scope match.
```

In Claude Code replace `$gameatlas-discover` with `/gameatlas-discover`. Both agents use the same [review procedure](../skills/gameatlas-discover/references/analysis.md). Work with one agent at a time. The agent explores the project and decides which sources to inspect. A local helper computes coverage and checks evidence without launching another model.

The working directory is `.gameatlas/analysis/` under the game root.

| File | Purpose |
| --- | --- |
| `plan.json` | Project ID, scope, planned system IDs, source files and gaps |
| `draft.json` | Complete v1 candidate, including preserved entries outside the current scope |
| `coverage.json` | Last saved checkpoints, progress counts, next step and cross-system findings |

Once a plan and draft exist, inspect current progress from the game root without changing any files.

```sh
node .agents/skills/gameatlas-discover/scripts/validate.mjs analyze status
```

Use the equivalent `.claude` path for Claude Code. The helper also accepts the following actions in place of `status`.

| Action | When to run it |
| --- | --- |
| `review <system-id>` | After inspecting every planned and cited file for this system and correcting its draft records |
| `links` | After all planned systems are reviewed and the agent has investigated interactions across systems |
| `finish` | After checking the draft and remaining gaps. This validates the current checkpoints and records completion. |

**Reading coverage.** The denominator is the review plan. Each system includes its declared files and evidence cited by its entities and internal relationships. A shared file counts once and requires current reviews for all planned systems using it. Cross-system relationship citations are checked in the link pass. Unplanned systems and declared gaps remain visible. Review checkpoints record the agent's assessment. They cannot certify that every game mechanic was found.

**Reading connections.** The report separates explicit directed links, conditions referring to other systems, and shared evidence files. Follow each condition path back into the original expression to check alternatives and exclusions. Shared files suggest where to look. Only the agent adds supported facts to the draft.

**Resuming.** Ask the agent to resume from `status` after an interruption. This recalculates progress from current files. A source change can make one or more system reviews stale. Changes to the draft, plan or evidence invalidate the link review. Missing files and invalid citations must be corrected before completion. New files outside the declared and cited inputs require a new exploration pass. The helper never overwrites `.gameatlas/knowledge.json`. The agent delivers the reviewed draft separately after final validation.
