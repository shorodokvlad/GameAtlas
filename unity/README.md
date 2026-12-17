# GameAtlas Editor Bridge

Optional Editor-only integration for Unity 6000.7 and the GameAtlas macOS app.

1. In Unity Package Manager, choose **Install package from disk** and select this directory's package.json.
2. Open the same project in both apps. Enable **Tools > GameAtlas > Live connection** in Unity.
3. Choose **Unity Editor** in GameAtlas to browse loaded objects. Select a ScriptableObject asset in Unity to see its serialized fields.

The connection is off by default. It writes local snapshots to the GameAtlas application support directory. These can contain private names and serialized strings. Disable the connection using the same menu to remove the current snapshot and stop selection requests. It opens no network port. No bridge code is included in player builds.

## Playtesting

With Live connection enabled and GameAtlas **Playtests** open on Mac, enter Play Mode and choose **Tools > GameAtlas > Record playtest**. Choose it again to stop before exiting Play Mode. Recording requires an active object tagged Player. It samples scene names, positions, frame rates and supported serialized counters locally. Disable Live connection to clear the bridge files. Export any sessions you want to keep from GameAtlas first.

Licensed under GNU AGPL version 3 only. See the repository LICENSE.
