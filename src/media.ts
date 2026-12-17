import type { Asset } from "./indexer.ts";
export const limit = 16 * 1024 * 1024;
export type Rect = { x: number; y: number; width: number; height: number };
export function slices(text: string) {
  if (!/^\s*spriteMode:\s*2\s*$/m.test(text)) return [];
  const rects: Rect[] = [];
  const pattern =
    /^[ \t]*rect:[ \t]*\r?\n(?:[ \t]*serializedVersion:.*\n)?\s*x:\s*([\d.]+)\s+y:\s*([\d.]+)\s+width:\s*([\d.]+)\s+height:\s*([\d.]+)/gm;
  for (const [, x, y, w, h] of text.matchAll(pattern)) {
    if (
      rects.length >= 512 ||
      ![x, y, w, h].every((v) => Number.isInteger(+v)) ||
      +w < 1 ||
      +h < 1
    )
      return [];
    rects.push({ x: +x, y: +y, width: +w, height: +h });
  }
  return rects;
}
export function frames(
  w: number,
  h: number,
  rects: Rect[] = [],
  cols = 0,
  rows = 0,
) {
  if (
    !cols &&
    !rows &&
    rects.length &&
    rects.every((r) => r.x + r.width <= w && r.y + r.height <= h)
  ) {
    return {
      source: "Unity sprite rectangles",
      list: rects.map((r) => ({ ...r, y: h - r.y - r.height })),
    };
  }
  let source = "Manual grid";
  if (!cols && !rows) {
    const ratio = Math.max(w, h) / Math.min(w, h);
    const n = Number.isInteger(ratio) && ratio <= 64 ? ratio : 1;
    cols = w > h ? n : 1;
    rows = h > w ? n : 1;
    source = n > 1 ? "Possible strip from aspect ratio" : "Single image";
  }
  if (cols < 1 || rows < 1 || cols * rows > 512 || w % cols || h % rows)
    return { source: "Choose an even grid with up to 512 cells", list: [] };
  const width = w / cols,
    height = h / rows;
  return {
    source,
    list: Array.from({ length: cols * rows }, (_, i) => ({
      x: (i % cols) * width,
      y: Math.floor(i / cols) * height,
      width,
      height,
    })),
  };
}
export function textureBytes(w: number, h: number, mips = false) {
  let bytes = w * h * 4;
  while (mips && (w > 1 || h > 1)) {
    w = Math.max(1, Math.floor(w / 2));
    h = Math.max(1, Math.floor(h / 2));
    bytes += w * h * 4;
  }
  return bytes;
}
export function peaks(samples: Float32Array, bins = 200) {
  const out = Array<number>(bins).fill(0);
  for (let i = 0; i < samples.length; i++) {
    const j = Math.floor((i * bins) / samples.length);
    out[j] = Math.max(out[j], Math.abs(samples[i]));
  }
  return out;
}
export function size(n: number) {
  return n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KiB"
      : (n / 1048576).toFixed(2) + " MiB";
}
export async function audit(
  files: Asset[],
  signal: AbortSignal,
  measure: (b: Blob) => Promise<{ width: number; height: number }>,
  progress: (n: number) => void,
) {
  const counts = new Map<number, number>(),
    groups = new Map<string, string[]>(),
    textures: { path: string; bytes: number; width: number; height: number }[] =
      [];
  const skipped: string[] = [];
  for (const a of files) counts.set(a.size, (counts.get(a.size) ?? 0) + 1);
  let i = 0;
  for (const a of files) {
    if (signal.aborted) throw new DOMException("Canceled", "AbortError");
    progress(++i);
    const check = a.size > 0 && counts.get(a.size)! > 1;
    if (!check && a.kind !== "Images") continue;
    if (a.size > limit) {
      skipped.push(a.path);
      continue;
    }
    try {
      const b = await a.read();
      if (b.size !== a.size) throw Error("File changed");
      if (check) {
        const hash = Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", await b.arrayBuffer()),
          ),
        ).join(",");
        const group = groups.get(hash) ?? [];
        group.push(a.path);
        groups.set(hash, group);
      }
      if (a.kind === "Images") {
        const { width, height } = await measure(b);
        textures.push({
          path: a.path,
          width,
          height,
          bytes: textureBytes(width, height),
        });
      }
    } catch {
      skipped.push(a.path);
    }
  }
  return {
    textures: textures.sort((a, b) => b.bytes - a.bytes),
    duplicates: [...groups.values()].filter((g) => g.length > 1),
    skipped,
  };
}
