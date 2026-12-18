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

Open the loopback address printed by Vite. Try the built-in Emberfall sample by choosing **Ash Knight.png → View dependencies → Ash Knight.prefab → Forest.unity**. The sample is synthetic and generated in memory.

Choose **Open project** and select the project root listed under [engine support](#engine-support). Search by relative path, filter by type, and select any card for its direct references. The number beside each filename counts directly referencing assets. Scan report lists warnings and unresolved identifiers.

## Engine support

Select the project folder itself. GameAtlas checks for a root-level Godot descriptor first, then an Unreal descriptor, then Unity's Assets folder. The sidebar shows the detected engine and the version when available. Godot's version comes from the features list. Unreal displays the descriptor's engine association.

| Engine | Select the folder containing | What GameAtlas reads |
| --- | --- | --- |
| Unity | `Assets/` | Asset files, GUID metadata, supported serialized references and ProjectSettings/ProjectVersion.txt |
| Godot | `project.godot` | Recognized scene, resource, script, shader, media, model, font and translation files |
| Unreal | A `.uproject` file | Content and Source files, including maps, binary packages and C++ source |

The library, Asset lab, project graph, design document, production board, blueprints and manual snapshots work across engines. Non-Unity projects use relative paths for asset identity. Renames can break saved links. Unity-specific tools include the Editor bridge, Playtests, Gameplay analysis, Project health and automatic Git history.

### Godot

![Emberfall GDScript declarations and source lines](godot.png)

Open **GDScript** and filter by symbol, file or declaration type. Select a source line to inspect the script in the library. **Dependencies** traces external resource paths in text scenes and resources, plus literal GDScript load, preload and quoted extends paths. **World explorer** groups reachable resources by scene. **Scan report** lists literal targets missing from the index.

The scanner reads text files up to 8 MiB. It recognizes common single-line declarations and skips comments and quoted text. Dynamic paths, UID-only links, binary resources and runtime behavior can leave gaps. Hidden directories and generated folders named node_modules, build, dist, bin or obj are excluded.

### Unreal

Open **Library** and filter by Scenes for `.umap` files or Scripts for C++ files. The index lists `.uasset` files under Other. Package contents, Blueprint logic and binary dependencies are unavailable. Use source media files in Asset lab. GameAtlas does not launch the editor.

### Adding an engine

Define root detection, allowed paths, type mapping and text parsing in [engines.ts](../src/engines.ts). The shared [indexer](../src/indexer.ts) caches parsed evidence and rebuilds reverse links. Unity retains its GUID resolution pass. Mirror supported paths in the [desktop reader](../src-tauri/src/main.rs) and add synthetic fixtures for both picker modes, excluded paths, missing references and refresh behavior.

## Privacy and refresh

In browser mode, project data stays in memory. GameAtlas reads files without editing them or uploading project contents. Reloading returns to the demo. No Unity plugin or account is required.

Browsers with the directory picker API check for changes every 15 seconds while the tab is visible. This enumerates files again and reuses parsed references by size and modification time. Use Refresh to force a fresh scan. On browsers with only folder input support, Refresh asks you to select the folder again.

## Unity indexing scope

- The index covers non-hidden files under Assets and reads ProjectSettings/ProjectVersion.txt for the Unity version.
- Links come from GUIDs in Unity metadata and supported serialized text formats. Binary data, files over 8 MiB for reference parsing, runtime loads and code-generated relationships can leave gaps. An unresolved reference may point into a package. A zero count does not prove an asset is safe to delete.
- Common browser image formats have previews. Other assets use type icons. Dependencies shows one or two levels of references.

## Exploring dependencies

![Emberfall scene and prefab references](dependencies.png)

Open **Dependencies** from the inspector. Arrows point from the asset holding a reference to the asset it uses. Click a node to select it and rebuild the view around it. Drag the background to pan, scroll to zoom, or use the fit button to recenter.

**Direct** shows immediate links. **2 levels** also follows users of users and dependencies of dependencies. Shared assets appear once, with all indexed links between visible nodes. The graph limits each column to 12 assets and flags partial views. Use the inspector for every direct link.

## Game content

![Gameplay categories and evidence in the inspector](content.png)

Open **Game content** to browse characters, enemies, weapons, items, locations, abilities, upgrades and systems. Select a category, search within it and check the inspector for the reason behind a suggestion. Use **View dependencies** to inspect the underlying Unity references.

The local rules in [src/content.ts](../src/content.ts) treat scenes as locations, then check the nearest matching folder, filename words and linked script names for prefabs. Conflicting script categories and unmatched entries remain unclassified. Rules use English naming conventions and can misclassify assets. Counts describe catalog entries, not verified in-game entities or completion status.

A prefab with a direct reference to a same-named image uses that image for its preview. The catalog hides the paired image card. The library keeps both files. No Unity files are edited.

## Gameplay analysis

Open **Gameplay analysis** to scan C# scripts and text-serialized Unity .asset and .prefab files. Mechanics are inferred from names. Use the file and line on a finding to check its meaning.

![Emberfall coin rewards and potion costs](gameplay.png)

- In **Resource flows**, choose `InventoryManager.coins` in the demo. Set CollectBounty to 3 and BuyPotion to 2. Starting with 40 coins, three rewards add 75 and two purchases cost 30, leaving 85. Reset scenario clears the counts. Including a variable cost makes the result unknown.
- **Progression** follows resolved Unity references in recognized fields such as `nextQuest` and prerequisites. An arrow runs from the earlier step to the later one.
- **Balance** compares matching numeric fields. Check units, prefab overrides and runtime limits in Unity before changing values.
- **Export Markdown** saves findings and progression links with source locations. Scenario counts are temporary and stay out of the report.

### Optional C# analysis

For symbol resolution and constant expressions, run this command from the GameAtlas checkout with the .NET 10 SDK.

```sh
npm run analyze -- "/path/to/Unity project"
```

Set `GAMEATLAS_DOTNET` to the dotnet executable if needed. On macOS the command can also find an SDK bundled with Unity Hub editors. Choose **Import Roslyn report** and select the generated JSON file printed by the command. Regenerate it after changing scripts. GameAtlas checks script hashes against the current scan.

Roslyn reads source in Assets without executing game code. It uses .NET references only, so Unity-specific types, conditional compilation and external assemblies can leave gaps. Both modes use static analysis. Projections assume each selected change occurs once per action and omit runtime conditions such as cooldowns and inventory caps. Keep reports private if project paths or symbol names are sensitive.

## World explorer

![Forest and Keep in the Emberfall scene map](world.png)

Choose **World explorer** and click a scene or use the scene selector. Drag to pan and scroll to zoom. Arrows represent direct serialized scene references. Shared assets do not create arrows. Layout is automatic and cannot establish geography, playable routes or runtime scene loads.

**Content** groups paired artwork with prefabs and omits scripts. **All files** includes scripts and separate images. Both follow indexed dependencies through nested assets and stop at other scenes. Each file appears once, regardless of instance count. A reference does not guarantee an object spawns in the scene.

Try **Forest → Enemies**, then **Keep → All files** and search for Knight.png. Open a row to inspect its dependency graph. Returning to World explorer preserves your scene selection for the current project.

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

## Project health

![Character relationships in the Emberfall demo](health.png)

Open **Project health** and select a card. Click a file to explore its dependencies.

- **Systems** lists likely system scripts, prefabs and data assets, with direct users and scene counts. Naming conventions drive this classification.
- **Characters & enemies** compares classified prefabs. Choose Ash Knight in the demo to see which scenes and scripts it shares with other prefabs. Co-occurrence cannot establish combat or dialogue behavior.
- **Progression** draws links between recognized upgrade and ability assets or prefabs. It reads inline GUID references and simple YAML lists in fields such as prerequisite, prerequisites, requiredUpgrade, requiredAbilities, requires and unlockedBy. Arrows run from a requirement to its dependent. Cycles and nodes blocked by cycles are flagged. Unlock logic in code is outside this scan.
- **Unresolved** lists each unknown GUID and its source. Leftover file metadata can supply a candidate missing path. Packages and duplicate identifiers can also cause unresolved links. The demo has an intentional missing badge.
- **Possibly unused** lists uniquely identified media, materials and prefabs with no indexed incoming links. It skips common special folders including Resources, Editor and StreamingAssets. Inspect runtime loading, Addressables and scan warnings before acting on any candidate. No files are removed.

## Asset lab

![Emberfall crystal animation and estimated texture memory](assets.png)

Open **Asset lab** in Emberfall. Select **Crystal.png**, press **Play**, adjust the frame rate or pause and step through the six frames. Select **Chime.wav** for audio controls and a peak waveform of the first channel.

### Sprite previews and revisions

GameAtlas reads supported sprite rectangles from Unity's multiple-sprite metadata in file order. Without usable rectangles, an integer aspect ratio up to 64 suggests a strip of square frames. A wide background can look like a strip. Set **Columns** and **Rows** to 1 for the whole image, or specify an evenly divided grid of up to 512 cells. **Auto** restores detection. Frame order and timing are preview settings and may differ from Unity animation clips.

Under **Compare revisions**, choose an earlier local image to see both versions and their dimensions side by side. The Mac app also offers recent local Git commits affecting Assets. It looks up the current path at that commit, so use a local file for renamed assets. History snapshots alone contain no image bytes.

### Auditing a project

Choose **Audit assets** to check indexed files on demand. The audit ranks the five largest decoded textures by estimated RGBA32 memory. This uses four bytes per pixel at source resolution. The individual preview also adds up a full mip chain. Review import size and compression for large textures and confirm actual use with the target platform's profiler.

Duplicate detection checks nonempty, equal-size files with SHA-256. In Emberfall the two chimes match. Open a result in the library and check references and import settings before deciding whether to consolidate files. GameAtlas leaves the project unchanged.

The preview and audit limit is 16 MiB per source file. Format support depends on the browser or desktop webview. Review **Skipped files** for incomplete measurements. An unsupported image can still match another file by hash.

## Blueprints

![Emberfall skill prerequisites and inspector](blueprints.png)

Open **Blueprints** in the Emberfall demo. On **Skills**, select Double jump. Its outgoing connection to Extra heart matches a serialized prerequisite. Use **Add node** to create another skill. Drag to arrange it, then draw from the right handle of the prerequisite to the left handle of the new skill. You can also use **Selected node** and **Connect to** in the inspector. Disconnect an outgoing link there. Removing a node removes its connections. Undo restores up to 30 individual changes while the view stays open.

| Board | Try it |
| --- | --- |
| Skills | Set point costs and check the total for all skills. A prerequisite cannot point back to itself through other skills. |
| Quests | Write conditions on outgoing branches. In Find the key, change Reward from 20 to 15 to match the demo asset. |
| Dialogue | Give each line a speaker and text. Label outgoing branches with player choices. A reply can lead back to an earlier line. |
| Crafting | Connect each ingredient to its product. Set the quantity on the outgoing connection and the unit price on each node. Select the product to see its price minus the cost of direct ingredients. The demo sword costs 70 to make and sells for 90. |
| Progression | Add a curve for each character stat. Set the level-one value, growth and exponent. Drag Preview level to inspect levels 1 through 50. With base 100, growth 5 and exponent 1, level 11 gives 150. |

### Checking implementation

Select a Unity asset on a node. Use **Compare field** to check a planned number against a detected numeric field. Progression compares the base value only. GameAtlas uses its local [gameplay scan](#gameplay-analysis) and shows the evidence type and line. Multiple matches are marked ambiguous. Skills and quests also check the direction of recognized links between the two selected assets. Missing evidence can mean the scanner cannot read the implementation. A match does not verify runtime behavior, dialogue text or branch conditions.

### Keeping your work

Blueprints leave Unity assets unchanged. The Mac app saves edits in local webview storage keyed by project path. The demo saves separately. Browser projects keep edits only for the open folder session. Use **Export blueprint** before closing or switching projects. The JSON includes all five boards, notes, text, layout and asset identifiers. Unique Unity GUIDs follow renames. Assets without a unique GUID use their path.

**Import blueprint** checks the file and asks before replacing all boards. The limits are 5 MiB, 150 nodes and 400 connections across the workspace. Keep a backup before clearing app data or moving a project.

## Design document

![Editing the Ash Knight profile in GameAtlas](design.png)

Open **Design document** to browse the current catalog. Write the game's premise in **Project overview**, then search for a character, enemy, item, location or system. Follow the links below a profile to inspect related entries. The source path opens the dependency graph.

- Descriptions and development notes are plain text. Set implementation status manually. The progress bar counts entries marked Implemented or Verified across the whole catalog.
- Rescans regenerate the catalog and relationships. Edits follow unique Unity GUIDs, falling back to the relative asset path for absent or duplicate GUIDs. Removed entries disappear from the document. Their notes can return if the same identifier reappears.
- Desktop edits are stored locally in the app's webview storage by absolute project path. The demo has its own local storage. Browser-selected project edits last only for the open session. Export before reloading or switching projects.
- **Export Markdown** includes the project overview and every current profile regardless of search or status filters. Development notes are excluded unless you tick **Include development notes**. Review relative paths and descriptions before sharing the file. The Markdown file is a readable export and cannot restore editor state.

## Project search

Choose **Search** in the sidebar or press **Cmd+K** on Mac or **Ctrl+K** on Windows and Linux. Start with `knight` in Emberfall to see the same character across assets, tasks and blueprint nodes. Use the up and down arrows in the search field and press Enter to open a result. Escape closes the dialog. Choose **Commands** to find a workspace by name.

![Emberfall search results across assets, tasks and blueprints](search.png)

Search matches all words in any order, ignoring case. It checks indexed asset paths, types, categories, GUIDs and GDScript declaration names, along with tasks, milestones, written design entries, development notes and blueprint nodes. It does not scan arbitrary source code or binary file contents. Results stay on the device. Exact titles and title prefixes appear first.

### Organizing assets

1. Open a file in Library and expand **Organize asset** in the inspector. Use **Favorite** or the star beside a search result to mark a file.
2. Enter comma-separated tags and collection names, then select **Save labels**. Names are trimmed, lowercased and deduplicated. A file can belong to several collections. Edit the list to remove a label.
3. In Search, combine file type, inferred category, reference status, tag, collection and favorites. These filters apply to assets only. **No incoming** means no indexed file links to that asset. Runtime use may still exist.
4. Expand **Save search and manage labels**, enter a name and choose **Save search**. Select the saved name to rerun it against the current index. Reusing the same name updates the filters. The adjacent remove button deletes only that saved search.

The Mac app saves organization data separately for each project path. The demo has its own local storage. Browser-selected folders keep data in memory. Use **Export organization** for a JSON backup before closing the tab. **Import organization** asks before replacing labels, favorites and saved searches in the open folder. Check the project before importing. The backup can contain relative paths, labels and private search terms.

A unique Unity GUID keeps labels attached when a file moves. Godot, Unreal and assets without unique GUIDs use relative paths. Reopening a project at a different root uses a separate storage location.

## Overview

![Emberfall health score, milestones and interactive file changes](overview.png)

Open **Overview** from the sidebar. The four summary cards lead to the scan report, production plan, asset library and script list. Asset totals include scripts. Sizes are source file sizes on disk. Task progress counts completed tasks across the whole plan.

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

## Design map

![Emberfall economy with coin rewards and purchases](design-map.png)

Open **Design map** in the demo. Select Coins to see what adds to the wallet and what spends it. Switch between direct links and two steps. The lists below follow longer paths by distance, including branches. An arrow describes the relationship written by the author. Inspect the detail and source before treating a link as a required condition. Paths alone do not describe alternatives, prove reachability or predict play time.

### Connect a coding agent

With Node.js 22.18 or newer, run `npm link --offline --ignore-scripts` once from the GameAtlas checkout after installing dependencies. This links the command to the checkout. Install and sign in to the Codex CLI. Run the following in a trusted game root. The default initialization starts a read-only Codex session. Source context can be sent to your configured provider and usage may count against your plan. For offline setup or another agent, run `gameatlas init --no-discovery` instead.

```sh
gameatlas init
gameatlas status
```

Initialization adds project skills in `.agents/skills/gameatlas/` and `.claude/skills/gameatlas/`. It preserves existing skill files. Start a new agent session in the project so the agent can discover the skill. For other tools, point the agent to `.gameatlas/README.md`. A useful follow-up prompt is

> Use the gameatlas skill to explain what the player must do before the first major upgrade. Trace the data and code, map every alternative, cite evidence and sync the result. Keep gameplay unchanged.

On a fresh or empty map, Codex inspects the game and proposes a first map of systems, rules and dependencies. GameAtlas validates the graph, referenced files and line ranges before saving. Open **Design map** to review the result. Citations can still be wrong and the first map may miss systems. If discovery fails, correct the reported problem and rerun `gameatlas init`. Populated maps and projects with a custom .gameatlas/build.mjs are preserved.

### Automatic Codex updates

After initialization, run `gameatlas watch --codex` from the game root and leave it running while editing. Stop with Ctrl+C. Each stable batch of changes can send project context to your Codex provider and consume plan usage. For a single pass use `gameatlas update`. Plain `gameatlas watch` remains offline.

GameAtlas polls every 2.5 seconds and waits for two matching scans. It compares content hashes with `.gameatlas/inventory.json` to detect edits, additions and deletions. The inventory includes cited evidence and common game scripts, scenes, configuration and data formats. Hidden folders, symlinks, common build and dependency directories and files over 16 MiB are excluded from automatic discovery. See [the file filters](../scripts/incremental.ts) for details. For existing maps without an inventory, the first pass compares previously cited sources and establishes a baseline for other files.

Codex receives the changed paths, affected concepts, direct links and an index of other IDs and labels. It can inspect source evidence. GameAtlas applies validated edits to changed concepts and their immediate neighbors. New entries must cite changed files. Deleting a source removes its remaining concepts and their links. Review indirect effects farther away manually. The dashboard reloads the generated graph in live projects.

If the sources or map change during review, the watcher discards the obsolete response and checks again. A failed patch is not automatically retried on identical inputs. Inspect the error, then use `gameatlas update` to retry. Use only one writer at a time. Projects with a custom `.gameatlas/build.mjs` use the builder workflow below.

### Keep the map current

- For manual or agent-authored facts, edit `.gameatlas/model.json` using [the example model](design-map.json). Use stable IDs, project-defined types and meaningful directed links. Cite relative source files and optionally line numbers. Describe costs, exceptions and uncertainty in the detail field.
- Run `gameatlas sync` after reviewing the model against its sources. This writes `gameatlas.graph.json` and stores source hashes in `.gameatlas/sources.json`. Use `gameatlas status` to list changed or missing evidence. Run `gameatlas watch` during development to update the graph from model edits and flag changed evidence until reviewed. This offline mode flags only cited evidence.
- For automatic extraction, ask the agent to write a project-specific builder that prints the same JSON shape on standard output. Review the script and its dependencies first. Run `gameatlas sync --builder .gameatlas/build.mjs` once or `gameatlas watch --builder .gameatlas/build.mjs` to rebuild from tracked inputs every time they change. Include each input as a cited source. The builder runs as a normal Node process with your permissions. Restart watch after reviewing builder edits. Stop with Ctrl+C. A failed build leaves the last graph available, so check the terminal for errors.
- Open the project in GameAtlas. The desktop app and live browser folder picker refresh the root graph automatically. Reopen folders selected as snapshots. For other engines use **Design map** and **Open graph** to view any generated file as a snapshot. Reopen it after updates.

The graph is separate from the asset count. The dashboard reads it as data and never executes project scripts. Limits are 4 MiB per graph, 5,000 concepts, 20,000 relationships and 16 MiB per tracked source. The diagram displays up to five concepts per column and 80 links. Review generated content before sharing or including it in game exports.

## Team workspaces

![Emberfall team assignments and asset feedback](team.png)

One teammate starts the workspace. Everyone else joins from that person's export. Use a private shared folder or a separate Git repository to exchange files. GameAtlas leaves the game project and Git operations to you.

1. Open **Team**, enter your name and choose **Create workspace**. This brings your existing production tasks and milestones into the workspace. Add teammates with **Add member** and choose **Export workspace**.
2. On another device, open the matching game project with the same folder name. Back up any existing local tasks with **Export plan** in Production first. In Team, choose **Import workspace**, select the JSON file and check the project and counts. Select your name under **Join as**. **Join and replace plan** replaces the local plan on first join.
3. Assign tasks in Team or edit **Assignee** in Production. Open an asset in Library and choose **Asset feedback** to leave a comment. Use **Resolve** or **Reopen** to track review work. **All assets** includes feedback for missing assets.
4. Export your updates under a separate filename. Import a teammate's copy from the same workspace to review changes. Independent changes combine automatically. When two people edit the same record, choose **Keep local** or **Keep incoming** for the entire record. Check for deleted records and unscheduled tasks before choosing **Apply merge**. Export the merged copy for the rest of the team.

The Mac app saves edits locally. In a browser-selected project, export before switching folders or reloading. Sharing is manual. **Editing as** selects a display name on this device. Names provide attribution without authentication or access controls.

Keep workspace files private. They include member names, tasks, milestones, relative asset paths, comments and activity history, including labels from deleted tasks. Game assets, personal design notes and blueprints stay separate. Imports are limited to 16 MiB.

## Production

![Emberfall production board with deadlines, priorities and linked Unity assets](production.png)

Open **Production** to see deadlines, feature progress, release targets and project inventory. The Emberfall demo includes sample work. Your own project starts with an empty plan.

1. Choose **New milestone**. Give it a name, release version and target date. Open **View tasks** to work within that milestone.
2. Choose **New task** or use **Create task** in the asset inspector. Add a description, feature, priority, due date and optional asset. Use the same feature name to group related work.
3. Drag cards between Backlog, In progress, Review and Done. You can also open a card and change **Status** with the keyboard. Each column sorts by priority, then earliest deadline. A task becomes overdue after the due date in your local time zone.
4. Click a linked asset to open it in the library. Links follow unique Unity GUIDs across renames. Assets without a unique GUID use their relative path. Reconnect missing links in the task editor.
5. Check **Overview** for feature completion. Progress counts Done tasks out of all assigned tasks. Design document statuses remain independent. Choose a feature to filter the board.
6. In **Milestones**, choose **Mark released** once the milestone has tasks and all are Done. Adding unfinished work, reopening a task or emptying a release clears its released status. Deleting a milestone keeps the tasks as unscheduled work. Release status is local planning data and never publishes a build or creates Git tags.

For a shared plan, use the [Team workspace](#team-workspaces) import and export controls. For individual plans, the Mac app saves plans locally by project path. The demo has separate local storage. In a browser-selected project, use **Export plan** before reloading or switching folders. Reopen the project, choose **Import plan**, check the counts and confirm replacement. The browser checks the project folder name. Verify the correct project when two folders have the same name. Exported JSON contains task descriptions and relative asset paths. Keep private plans out of public repositories.

## Project graph

![Gameplay groups and directed references in Emberfall](architecture.png)

Choose **Project graph** for a project-wide overview. Switch between **Gameplay** and **Asset types**. Each file belongs to one group, including paired artwork. Internal links stay inside the group count. Arrows point from a user to its dependency. Solid mint arrows show Unity references. Dashed amber arrows show possible C# references.

- Select a group to browse its files. **Links** lists relationships touching that group, including internal links. Clear the group to search the whole index. Try searching for `pickup inventory` in Emberfall. Search terms can match either path, a group or the inferred type name.
- Select a file or choose **Analyze impact** in the library inspector. **Impact** follows incoming links at every depth, counts each dependent once and shows the next step on one shortest path. **References** shows direct outgoing links. Click a file to center the graph on it. The drawing shows two levels with at most six assets per column. The lists remain searchable beyond those limits.
- Open **Systems** and select **InventoryManager.cs**. Turn off **Infer C# links** to remove the inferred link from Pickup while keeping the serialized link from Ember Chest.

The graph reads local C# files only when script inference is enabled in this view. It matches identifier tokens to type declarations found in a single source file. It skips binary, unreadable and larger-than-2-MiB scripts. It does not execute or compile the code. Namespace collisions, generated code, reflection and conditional builds can produce missing or incorrect results. Any inferred step marks the displayed impact path as inferred. These hints stay separate from the Unity index and do not change project health findings. Check actual behavior in Unity before changing or removing an asset.

## Playtests

![Emberfall movement heatmap and session comparison](playtests.png)

Try the two Emberfall recordings in **Playtests**. Choose a session and a baseline under **Compare with**. Change is the selected value minus the baseline. Totals cover the whole recording, so check duration when comparing runs. The movement map alone filters by scene. It fits each recording independently to its world coordinate range. Choose XY for a side view or XZ for a ground plane. Gold cells have the most samples.

### Capture a local recording

1. Set up the [Unity Editor bridge](#unity-editor) on Mac. Open **Playtests** in GameAtlas and keep the view open. Recording starts only when you request it.
2. Enter Play Mode with an active object tagged Player. Choose **Tools > GameAtlas > Record playtest**. The first matching player supplies the samples.
3. Choose the menu item again to stop. Wait for **Recording stopped** before leaving Play Mode. Use **Export session** to keep a JSON copy outside your project. Both desktop and browser support **Import session** up to 2 MiB.
4. Record another run and choose the first as a baseline. The view retains up to 12 runs in memory for the open folder. Closing or reopening the project can discard them. Importing the same recording ID replaces its existing entry.

The bridge writes the latest session beside its other local exchange files. Disable Live connection to remove them. Exported JSON includes timestamps, scene names, player identifiers, positions, FPS and counters. Treat these files as private. No data goes to a server.

### Reading the results

The recorder takes at most two samples per second and stops at 3,600 samples. FPS is the average over each sampling interval in the Editor. Lowest FPS is the lowest interval average. Missing players create gaps. The history shows the latest 60 changes.

GameAtlas reads the first matching serialized numeric field from MonoBehaviours on the player itself. The following names are case-sensitive.

| Metric | Supported fields | Interpretation |
| --- | --- | --- |
| Health | `currentHealth`, `health`, `hp` | Drops count as damage. A positive value crossing to zero or below counts as one death. |
| Currency | `coins`, `gold`, `money` | Positive changes count as income and negative changes as spending. |
| Quests | `completedQuests`, `questsCompleted` | Increases count as completions. |

Changes require two consecutive readings on the same actor. N/A means insufficient evidence. Brief events, instant respawns, simultaneous rewards and purchases, and values on separate manager objects may go undetected. These estimates depend on your game's field semantics.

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
