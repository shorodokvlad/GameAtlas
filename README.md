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
- Common browser image formats have previews. Other assets use type icons. Dependencies shows one or two levels of references.
- The library tracks files. Gameplay concepts such as upgrade trees and character progression are future work.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

With Google Chrome installed, use CHROME=chrome npm run test:e2e on macOS or Linux to run the browser tests with Chrome instead.

## Exploring dependencies

![Emberfall scene and prefab references](docs/dependencies.png)

Open **Dependencies** from the inspector. Arrows point from the asset holding a reference to the asset it uses. Click a node to select it and rebuild the view around it. Drag the background to pan, scroll to zoom, or use the fit button to recenter.

**Direct** shows immediate links. **2 levels** also follows users of users and dependencies of dependencies. Shared assets appear once, with all indexed links between visible nodes. The graph limits each column to 12 assets and flags partial views. Use the inspector for every direct link.

## Game content

![Gameplay categories and evidence in the inspector](docs/content.png)

Open **Game content** to browse characters, enemies, weapons, items, locations, abilities, upgrades and systems. Select a category, search within it and check the inspector for the reason behind a suggestion. Use **View dependencies** to inspect the underlying Unity references.

The local rules in src/content.ts treat scenes as locations, then check the nearest matching folder, filename words and linked script names for prefabs. Conflicting script categories and unmatched entries remain unclassified. Rules use English naming conventions and can misclassify assets. Counts describe catalog entries, not verified in-game entities or completion status.

A prefab with a direct reference to a same-named image uses that image for its preview. The catalog hides the paired image card. The library keeps both files. No Unity files are edited.

## World explorer

![Forest and Keep in the Emberfall scene map](docs/world.png)

Choose **World explorer** and click a scene or use the scene selector. Drag to pan and scroll to zoom. Arrows represent direct serialized scene references. Shared assets do not create arrows. Layout is automatic and cannot establish geography, playable routes or runtime scene loads.

**Content** groups paired artwork with prefabs and omits scripts. **All files** includes scripts and separate images. Both follow indexed dependencies through nested assets and stop at other scenes. Each file appears once, regardless of instance count. A reference does not guarantee an object spawns in the scene.

Try **Forest → Enemies**, then **Keep → All files** and search for Knight.png. Open a row to inspect its dependency graph. Returning to World explorer preserves your scene selection for the current project.
