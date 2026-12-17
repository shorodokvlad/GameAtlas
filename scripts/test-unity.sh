#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
editor="${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/6000.7.0f1/Unity.app/Contents/MacOS/Unity}"
test -x "$editor" || { echo "Set UNITY_EDITOR to the Unity executable"; exit 1; }
fixture="$(mktemp -d /private/tmp/AtlasUnity.XXXXXX)"
echo "Unity test project: $fixture"
mkdir -p "$fixture/Assets/Editor" "$fixture/Packages" "$fixture/ProjectSettings"
touch "$fixture/.atlas-smoke"
cp tests/unity/{AtlasFixture,BridgeSmoke,PlaySmoke}.cs "$fixture/Assets/Editor/"
cp tests/unity/AtlasMarker.cs "$fixture/Assets/"
node -e 'console.log(JSON.stringify({dependencies:{"dev.gameatlas.editor":"file:"+process.cwd()+"/unity"}}))' > "$fixture/Packages/manifest.json"
echo 'm_EditorVersion: 6000.7.0f1' > "$fixture/ProjectSettings/ProjectVersion.txt"
"$editor" -batchmode -nographics -projectPath "$fixture" -executeMethod BridgeSmoke.Run -quit -logFile "$fixture/smoke.log"
grep 'ATLAS_TEST passed' "$fixture/smoke.log"
"$editor" -batchmode -nographics -projectPath "$fixture" -executeMethod PlaySmoke.Run -logFile "$fixture/play.log"
grep 'ATLAS_PLAY passed' "$fixture/play.log"
