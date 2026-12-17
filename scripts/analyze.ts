import { existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const hub = "/Applications/Unity/Hub/Editor";
const bundled = existsSync(hub)
  ? readdirSync(hub)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map(
        (v) =>
          hub +
          "/" +
          v +
          "/Unity.app/Contents/Resources/Scripting/DotNetSdk/dotnet",
      )
      .find(existsSync)
  : undefined;
if (!process.argv[2]) throw Error("Pass the Unity project root.");
const dotnet = process.env.GAMEATLAS_DOTNET || bundled || "dotnet";
execFileSync(
  dotnet,
  [
    "run",
    "--project",
    "scripts/roslyn/GameAtlas.csproj",
    "--configuration",
    "Release",
    "--",
    resolve(process.argv[2]),
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DOTNET_CLI_TELEMETRY_OPTOUT: "1",
      DOTNET_NOLOGO: "1",
      DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: "true",
    },
  },
);
