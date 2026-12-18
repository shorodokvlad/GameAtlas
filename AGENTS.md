# GameAtlas project rules

These rules apply throughout the repository. Read [README.md](README.md) and the [user guide](docs/guide.md) before changing documented behavior.

## Product boundaries

- GameAtlas must never hardcode game-specific logic. All game-specific knowledge must come from the analyzed project. GameAtlas provides the structure, visualization, validation and agent integration. Keep project names, mechanics, entity types, prices and progression rules out of shared logic. Use synthetic data only in examples, demos and tests. Verify changes to the knowledge model against at least two unrelated game designs.
- Keep GameAtlas local-first. The core workflow must run without an account, hosted backend, telemetry, Unity plugin or network access after installation.
- Treat selected Unity projects as read-only. Never edit assets, regenerate metadata, delete files or change a user's Git working tree. Write exports only to an explicit destination. Keep application state separate from project files.
- Keep the browser app usable independently of Tauri. Gate native behavior on desktop availability. Explain differences in refresh, persistence and export behavior.
- Use only synthetic or explicitly approved examples. Never commit game projects, private paths, exports, credentials, signing keys, build products or screenshots of private assets.
- Preserve the GNU AGPL version 3 only license. Keep LICENSE verbatim and use AGPL-3.0-only in package metadata. Check dependency licenses before adding packages.

## Writing and interface design

- **Never use the middle dot (U+00B7) or bullet character (U+2022).** This applies to project-authored UI, titles, code, comments, examples, documentation, tests, generated copy, exports, commit messages and screenshots. Do not substitute HTML entities, Unicode escapes or decorative dot-like separators. Preserve user-supplied names, paths, notes and Git data verbatim.
- Use parentheses for counts, commas for related facts, full sentences for explanations and CSS spacing for separate controls. Write Markdown lists with hyphens. The text regression check is in `tests/style.test.ts`. Check screenshots separately.
- Use short, descriptive labels and consistent view names. Keep the dark palette, mint selection states, local fonts and crisp pixel-art previews. Reuse existing controls and spacing.
- Use semantic elements, keyboard-accessible controls, visible focus states and accessible names for icons. Show status in text as well as color. Test long file paths, narrow screens, empty projects and errors.
- Explain the evidence behind every inference. Distinguish references, inferred categories and manual implementation status. Never describe zero incoming references as proof that deletion is safe.

## Code and data

- Use strict TypeScript with React for the interface and Rust for the Tauri backend. Format changed TypeScript, CSS and JSON with Prettier and Rust with cargo fmt. Avoid unrelated formatting changes.
- Keep scanning in `src/indexer.ts`, classification in `src/content.ts`, scene traversal in `src/world.ts`, and document generation in `src/design.ts`. Keep these modules independent of rendering and native APIs.
- Keep native calls in the desktop integration layer and validate access in `src-tauri/src/main.rs`. Restrict reads to registered project roots. Reject traversal and symlink escapes. Pass Git arguments directly without a shell. Never fetch, check out, stage or commit in a selected game repository.
- Respect the scanner's file size and concurrency limits. Bound scene traversal and handle cycles. Test duplicate GUIDs, unresolved references, cache invalidation and missing files when changing indexing.
- Keep project state isolated. Preserve unique GUID identity across renames and use paths for ambiguous or absent GUIDs. Protect existing snapshots and notes when changing storage formats. Keep development notes out of exports unless explicitly included.
- Use npm and the checked-in lockfiles. Commit dependency changes together with their lockfile updates. Avoid dependencies for small tasks the existing stack handles.

## Working process

1. Check `git status --short` and inspect the relevant code and tests. Preserve unrelated work.
2. Implement in small, independently reviewable steps. Add a regression test for behavior changes. Use `src/demo.ts` or temporary fixtures.
3. Run the relevant checks below. Report failures, skipped checks and platform limitations accurately.
4. Keep README concise and put detailed procedures in `docs/guide.md`. Refresh affected images using Emberfall. Inspect generated files and links.
5. Review the diff and run `git diff --check`. Make small local commits with descriptive messages for requested work. Do not push, publish, tag releases or rewrite history without explicit authorization.

## Verification

Run commands from the repository root with Node.js 22.18 or newer. Install dependencies with `npm ci`.

| Change | Checks |
| --- | --- |
| Source or documentation | `npm test` and `npm run build` |
| UI or browser integration | `npx playwright install chromium` once, then `npm run test:e2e` |
| Visual changes | `npm run screenshots` and review the updated views |
| Rust or native integration | `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`, `cargo test --release --manifest-path src-tauri/Cargo.toml`, and `npm run desktop` on macOS |
| License or package metadata | Compare LICENSE with the official GNU text and check both npm and Cargo identifiers |

On macOS or Linux, prefix browser commands with `CHROME=chrome` to use installed Google Chrome. The desktop bridge Playwright test simulates native calls. Report actual native app tests separately. The local macOS signature is for development only.
