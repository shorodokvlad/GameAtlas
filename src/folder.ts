import { detect, safeRelative } from "./engines.ts";
import { type Source } from "./indexer.ts";
export const knowledgePath = ".gameatlas/knowledge.json";
export type Folder = {
  root?: string;
  name: string;
  files: () => Promise<Source[]>;
  live: boolean;
};

type Picker = () => Promise<FileSystemDirectoryHandle>;
const picker = (window as Window & { showDirectoryPicker?: Picker })
  .showDirectoryPicker;

export async function choose(): Promise<Folder> {
  if (!picker) return fallback();
  const root = await picker.call(window);
  return {
    name: root.name,
    live: true,
    files: async () => {
      const all: Source[] = [];
      const names: string[] = [];
      for await (const [name, entry] of root.entries())
        if (
          entry.kind === "file" ||
          name === "Assets" ||
          name === "ProjectSettings"
        )
          names.push(name);
      const adapter = detect(names);
      if (!adapter) return [];
      async function visit(dir: FileSystemDirectoryHandle, prefix: string) {
        for await (const [name, entry] of dir.entries()) {
          const path = prefix + name;
          if (path === ".gameatlas" && entry.kind === "directory") {
            await visit(entry, path + "/");
            continue;
          }
          if (
            prefix === ".gameatlas/" &&
            (path !== knowledgePath || entry.kind !== "file")
          )
            continue;
          if (
            path !== knowledgePath &&
            (!safeRelative(path) ||
              !adapter?.includes(path, entry.kind === "directory"))
          )
            continue;
          if (entry.kind === "directory") await visit(entry, path + "/");
          else {
            const file = await entry.getFile();
            all.push({
              path,
              modified: file.lastModified,
              size: file.size,
              read: async () => file,
            });
          }
        }
      }
      await visit(root, "");
      return all;
    },
  };
}

function fallback(): Promise<Folder> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.oncancel = () => reject(new DOMException("Canceled", "AbortError"));
    input.onchange = () => {
      const selected = Array.from(input.files ?? []);
      const name = selected[0]?.webkitRelativePath.split("/")[0] ?? "";
      const files = selected.map((file) => ({
        path: file.webkitRelativePath.slice(name.length + 1),
        modified: file.lastModified,
        size: file.size,
        read: async () => file,
      }));
      const adapter = detect(files.map((f) => f.path));
      resolve({
        name,
        live: false,
        files: async () =>
          files.filter(
            (f) =>
              adapter &&
              (f.path === knowledgePath ||
                (safeRelative(f.path) && adapter.includes(f.path, false))),
          ),
      });
    };
    input.click();
  });
}
