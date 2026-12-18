import type { Kind } from "./indexer.ts";
export type Engine = "Unity" | "Godot" | "Unreal";
export type Declaration = { kind: string; name: string; line: number };
export type Evidence = {
  refs: string[];
  declarations?: Declaration[];
  version?: string;
};
type Adapter = {
  name: Engine;
  marker: (path: string) => boolean;
  includes: (path: string, dir: boolean) => boolean;
  kind: (path: string) => Kind | undefined;
  text: RegExp;
  inspect: (path: string, text: string) => Evidence;
};
export function safeRelative(p: string) {
  return (
    !p.includes("\\") &&
    !p.includes("\0") &&
    p.split("/").every((x) => x && !x.startsWith("."))
  );
}
function resolve(path: string, ref: string) {
  if (ref.startsWith("res://")) return ref.slice(6);
  const parts = path.split("/").slice(0, -1);
  for (const part of ref.split("/")) {
    if (part === "..") {
      if (!parts.length) return ref;
      parts.pop();
    } else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}
function godot(path: string, text: string): Evidence {
  const refs = new Set<string>(),
    declarations: Declaration[] = [];
  const add = (ref: string) => {
    if (ref) refs.add(resolve(path, ref));
  };
  const script = /\.gd$/i.test(path);
  let triple = "";
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (!script) {
      if (/^\s*\[ext_resource\s/.test(raw)) {
        const ref = /\bpath\s*=\s*"([^"]+)"/.exec(raw)?.[1];
        if (ref) add(ref);
      }
      continue;
    }
    let code = "";
    for (let j = 0; j < raw.length;) {
      const q = raw[j];
      if (triple) {
        const end = raw.indexOf(triple, j);
        if (end < 0) break;
        j = end + 3;
        triple = "";
        continue;
      }
      if (q === "#") break;
      if (q !== "'" && q !== '"') {
        code += q;
        j++;
        continue;
      }
      if (raw.startsWith(q.repeat(3), j)) {
        triple = q.repeat(3);
        j += 3;
        continue;
      }
      const begin = ++j;
      while (j < raw.length && raw[j] !== q) j += raw[j] === "\\" ? 2 : 1;
      if (
        j < raw.length &&
        (/^\s*extends\s+$/.test(code) ||
          (/\b(?:load|preload)\s*\(\s*$/.test(code) &&
            /^\s*\)/.test(raw.slice(j + 1))))
      )
        add(raw.slice(begin, j));
      code += " STRING ";
      j++;
    }
    const m =
      /^\s*(?:static\s+)?(class_name|extends|signal|func|const|@export(?:_\w+)?(?:\([^)]*\))?\s+var)\s+(\w+)/.exec(
        code,
      );
    if (m && m[2] !== "STRING")
      declarations.push({
        kind: m[1].startsWith("@") ? "export" : m[1],
        name: m[2],
        line: i + 1,
      });
  }
  return {
    refs: [...refs],
    declarations: script ? declarations : undefined,
    version:
      path === "project.godot"
        ? /^\s*config\/features\s*=.*?"(\d+\.\d+[^"]*)"/m.exec(text)?.[1]
        : undefined,
  };
}
export const adapters: Adapter[] = [
  {
    name: "Godot",
    marker: (p) => p === "project.godot",
    includes: (p, d) =>
      !p
        .split("/")
        .some((part) =>
          ["node_modules", "build", "dist", "bin", "obj"].includes(part),
        ) &&
      (d ||
        p === "project.godot" ||
        /\.(tscn|scn|tres|res|gd|cs|gdshader|gdshaderinc|png|jpg|jpeg|webp|gif|bmp|avif|tga|psd|tif|tiff|exr|svg|wav|mp3|ogg|aiff|flac|fbx|obj|blend|gltf|glb|ttf|otf|gdextension|translation)$/i.test(
          p,
        )),
    kind: (p) =>
      /\.(tscn|scn)$/i.test(p)
        ? "Scenes"
        : /\.gd$/i.test(p)
          ? "Scripts"
          : /\.gdshader(inc)?$/i.test(p)
            ? "Materials"
            : /\.svg$/i.test(p)
              ? "Images"
              : undefined,
    text: /^(?:project\.godot|.*\.(?:gd|tscn|tres))$/i,
    inspect: godot,
  },
  {
    name: "Unreal",
    marker: (p) => /^[^/.][^/]*\.uproject$/i.test(p),
    includes: (p, d) =>
      /^(Content|Source)\//.test(p) ||
      (d ? /^(Content|Source)$/.test(p) : /^[^/]+\.uproject$/i.test(p)),
    kind: (p) =>
      /\.umap$/i.test(p)
        ? "Scenes"
        : /\.(cpp|hpp|h|c|inl)$/i.test(p)
          ? "Scripts"
          : undefined,
    text: /^[^/]+\.uproject$/i,
    inspect: (_, text) => {
      const v = JSON.parse(text).EngineAssociation;
      return { refs: [], version: typeof v === "string" ? v : undefined };
    },
  },
  {
    name: "Unity",
    marker: (p) =>
      p === "Assets" ||
      p.startsWith("Assets/") ||
      p === "ProjectSettings" ||
      p === "ProjectSettings/ProjectVersion.txt",
    includes: (p, d) =>
      p.startsWith("Assets/") ||
      p === "ProjectSettings/ProjectVersion.txt" ||
      (d && (p === "Assets" || p === "ProjectSettings")),
    kind: () => undefined,
    text: /$^/,
    inspect: () => ({ refs: [] }),
  },
];
export function detect(paths: string[]) {
  return adapters.find((a) =>
    paths.some((p) => safeRelative(p) && a.marker(p)),
  );
}
