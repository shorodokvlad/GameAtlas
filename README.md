# GameAtlas

A local Unity asset explorer. Pick a sprite, find the prefabs that reference it, then follow those prefabs to their scenes.

![Emberfall demo showing the asset library and inspector](docs/preview.png)

## Run locally

Use Node.js 22.18+ and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open the loopback address printed by Vite. Try the built-in Emberfall sample by choosing **Ash Knight.png → View dependencies → Ash Knight.prefab → Forest.unity**. The sample is synthetic and generated in memory.

Choose **Open project** and select the Unity root containing Assets and ProjectSettings. Search by relative path, filter by type, and select any card for its direct references. The number beside each filename counts directly referencing assets. Scan report lists warnings and unresolved identifiers.

## Privacy and refresh

Project data stays in browser memory. GameAtlas reads files without editing them or uploading project contents. Reloading returns to the demo. No Unity plugin or account is required.

Browsers with the directory picker API check for changes every 15 seconds while the tab is visible. This enumerates files again and reuses parsed references by size and modification time. Use Refresh to force a fresh scan. On browsers with only folder input support, Refresh asks you to select the folder again.

## Scope

- The index covers non-hidden files under Assets and reads ProjectSettings/ProjectVersion.txt for the Unity version.
- Links come from GUIDs in Unity metadata and supported serialized text formats. Binary data, files over 8 MiB for reference parsing, runtime loads and code-generated relationships can leave gaps. An unresolved reference may point into a package. A zero count does not prove an asset is safe to delete.
- Common browser image formats have previews. Other assets use type icons. Dependencies shows one hop at a time.
- The library tracks files. Gameplay concepts such as upgrade trees and character progression are future work.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

With Google Chrome installed, use CHROME=chrome npm run test:e2e on macOS or Linux to run the browser tests with Chrome instead.
