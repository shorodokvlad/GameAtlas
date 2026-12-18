<p align="center">
  <img src="src-tauri/atlas.svg" width="100" alt="GameAtlas logo">
</p>
<h1 align="center">GameAtlas</h1>
<p align="center"><strong>Explore Unity, Godot and Unreal projects and keep your game design document up to date.</strong></p>
<p align="center">
  <a href="LICENSE"><img alt="GNU AGPL version 3 only" src="https://img.shields.io/badge/license-AGPL--3.0--only-69e4c3"></a>
  <a href="#quick-start"><img alt="Node.js 22.18 or newer" src="https://img.shields.io/badge/Node.js-22.18%2B-43853d"></a>
  <a href="#choose-your-workflow"><img alt="Browser and macOS" src="https://img.shields.io/badge/platform-browser%20%7C%20macOS-7182c4"></a>
</p>
<p align="center">
  <a href="#quick-start">Quick start</a> &nbsp; / &nbsp;
  <a href="docs/guide.md">User guide</a> &nbsp; / &nbsp;
  <a href="#contributing">Contributing</a> &nbsp; / &nbsp;
  <a href="#license">License</a>
</p>

![GameAtlas asset library with the Ash Knight sprite selected and its references visible in the inspector](docs/preview.png)

Before you replace a sprite, find every indexed prefab that uses it and follow those links to the scenes it appears in. GameAtlas builds that map from local Unity files. It also traces Godot resource paths and inventories Unreal content and source files. You can also compare revisions, track implementation status and export a design document as Markdown.

**The core explorer requires no Unity plugin, account or cloud upload.** Try the built-in Emberfall project before opening your own game.

## Quick start

**Automatic design map**. With the [CLI linked and Codex signed in](docs/guide.md#connect-a-coding-agent), run `gameatlas init` in a trusted game folder. Codex reads project sources through your configured provider and creates a first map. Run [`gameatlas watch --codex`](docs/guide.md#automatic-codex-updates) to update affected concepts as you work. Each batch can consume Codex usage. Use `gameatlas init --no-discovery` for offline setup.

Install [Node.js](https://nodejs.org/) 22.18 or newer with npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. In Emberfall, choose **Ash Knight.png → View dependencies → Ash Knight.prefab → Forest.unity** to trace your first reference.

Choose **Open project** and select the folder containing Unity’s `Assets/`, Godot’s `project.godot` or an Unreal `.uproject` file. See [engine support](docs/guide.md#engine-support) for supported formats and limits.

## Explore your game

| Question | Where to look |
| --- | --- |
| Where is that file, task or design note? | [Project search](docs/guide.md#project-search) opens with Cmd+K or Ctrl+K. Combine filters, star assets and save searches. |
| What needs attention today? | [Overview](docs/guide.md#overview) combines project health, milestones, file changes and a recent-project switcher. |
| Who owns a task and which assets need review? | [Team](docs/guide.md#team-workspaces) shows assignments, asset feedback and activity. Exchange JSON files and review conflicting edits. |
| How do the rules of my game fit together? | [Design map](docs/guide.md#design-map) follows source-backed relationships maintained with Codex, Claude Code or another coding agent. |
| What is left for the next release? | [Production](docs/guide.md#production) tracks tasks, linked assets, feature progress and milestones. |
| How could a change affect the game? | [Project graph](docs/guide.md#project-graph) groups assets, searches relationships and traces potential impact across scenes and C# scripts. |
| What is loaded in the Editor right now? | [Unity Editor](docs/guide.md#unity-editor) shows live scene objects, serialized fields and missing components with the optional [Unity package](unity/). |
| What happened during a playtest? | [Playtests](docs/guide.md#playtests) compares movement, health, currency, quest counts and frame rates across local recordings. |
| How do rewards and costs interact? | [Gameplay analysis](docs/guide.md#gameplay-analysis) traces resource changes, models spending and maps quest prerequisites. |
| Which assets depend on this file? | [Dependencies](docs/guide.md#exploring-dependencies) shows incoming and outgoing links. |
| Which characters, weapons and upgrades exist? | [Game content](docs/guide.md#game-content) groups assets and explains each match. |
| What does each scene reference? | [World explorer](docs/guide.md#world-explorer) maps scenes and their inventories. |
| What changed since the last milestone? | [Development history](docs/guide.md#development-history) compares Git revisions or snapshots by scene and category. |
| Which files need review? | [Project health](docs/guide.md#project-health) highlights unresolved references, possible unused assets and circular prerequisites. |
| Which files use the most texture memory or share identical content? | [Asset lab](docs/guide.md#asset-lab) estimates texture sizes, checks duplicates and previews sprites, audio and image revisions. |
| How do planned skills, quests and rewards compare with Unity? | [Blueprints](docs/guide.md#blueprints) lets you draw branches, price recipes and tune progression curves. |
| What have we designed and implemented? | [Design document](docs/guide.md#design-document) combines generated profiles with your descriptions, notes and statuses. |

| Dependency graph | World explorer |
| --- | --- |
| [![Dependency graph for Ash Knight](docs/dependencies.png)](docs/dependencies.png) | [![Forest and Keep scene inventories](docs/world.png)](docs/world.png) |
| **Development history** | **Design document** |
| [![Comparing two sample revisions](docs/history.png)](docs/history.png) | [![Editing the Ash Knight profile](docs/design.png)](docs/design.png) |

[![Production board with Emberfall tasks grouped by status](docs/production.png)](docs/guide.md#production)

## Choose your workflow

| Feature | Browser | macOS desktop |
| --- | --- | --- |
| Unity Editor connection | Setup instructions only | Optional package for Unity 6000.7 or later |
| Project access | Choose a folder per session | Recent projects and automatic reopening |
| Refresh | Every 15 seconds with directory access, otherwise reselect the folder | Native file watcher with periodic refresh |
| Unity Git history | [Import a local export](docs/guide.md#committed-changes) | Automatic checks every 20 seconds |
| Tags, favorites, collections and saved searches | Export and import organization JSON | Saved locally per project |
| Blueprints | Export and import a blueprint file | Saved locally per project |
| Team workspaces | Export before switching folders or reloading | Saved locally per project. Export to share updates |
| Production plans | Export and import a plan file | Saved locally per project |
| Snapshots and project notes | Export before switching or reloading | Saved locally per project |

### Build the macOS app

Install Rust and Xcode Command Line Tools alongside Node.js. From the repository root, run

```sh
npm ci
npm run desktop
open src-tauri/target/release/bundle/macos/GameAtlas.app
```

The desktop build runs without a development server. It is signed locally for development and has no Apple notarization. See the [desktop guide](docs/guide.md#macos-desktop-app) for storage locations and Git behavior.

## Privacy and limitations

GameAtlas reads project files locally. Scanning leaves your project files untouched. Exports can contain relative paths, commit subjects and design details. Review them before sharing. Development notes are excluded from Markdown by default.

The scanner resolves Unity GUIDs in supported text files. Binary serialization, files over 8 MiB, packages and runtime loading can leave gaps. **Review an asset in Unity before deleting it**, even when GameAtlas finds no references. Scene arrows show serialized references and cannot establish playable routes.

## Contributing

Start with the [project rules](AGENTS.md). Use the synthetic Emberfall demo or a small reproducible fixture for bug reports. Include your platform, engine version, steps to reproduce and expected behavior. Keep private project files out of issues and pull requests.

Run the checks for your change from the repository root.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

For native changes, also run `cargo test --release --manifest-path src-tauri/Cargo.toml` on macOS. Run `npm run screenshots` to refresh the demo images after visible changes.

## License

GameAtlas is licensed under the [GNU Affero General Public License version 3 only](LICENSE) (`AGPL-3.0-only`).
