import { test } from "node:test";
import assert from "node:assert/strict";
import { frames, textureBytes, peaks, audit, limit } from "../src/media.ts";
import { scan } from "../src/indexer.ts";
function file(path: string, text: string) {
  return {
    path: "Assets/" + path,
    size: text.length,
    modified: 0,
    read: async () => new Blob([text]),
  };
}
test("cached sprite rectangles convert Unity bottom-left coordinates and respect metadata changes", async () => {
  const png = file("Hero.png", "abc");
  const meta = file(
    "Hero.png.meta",
    "spriteMode: 2\n    rect:\n      serializedVersion: 2\n      x: 2\n      y: 1\n      width: 3\n      height: 4\n",
  );
  const first = await scan([png, meta]);
  const second = await scan([png, meta], first);
  const r = second.assets.get(png.path)!.slices;
  assert.deepEqual(frames(16, 8, r).list, [
    { x: 2, y: 3, width: 3, height: 4 },
  ]);
  assert.equal(
    (
      await scan(
        [
          png,
          {
            ...meta,
            modified: 1,
            read: async () => new Blob(["spriteMode: 1"]),
          },
        ],
        second,
      )
    ).assets.get(png.path)?.slices,
    undefined,
  );
  assert.equal(frames(64, 16).list.length, 4);
  assert.equal(frames(16, 16, [], 3, 3).list.length, 0);
  assert.equal(frames(16, 16, [], 2, 2).list[3].x, 8);
});
test("mip chains include narrow tails and waveform retains negative peaks", () => {
  assert.equal(textureBytes(4, 2, true), 44);
  assert.deepEqual(peaks(new Float32Array([0, -1, 0.25, 0.5]), 2), [1, 0.5]);
});
test("audit hashes equal sizes, distinguishes bytes and skips large images", async () => {
  const { assets } = await scan([
    file("a.wav", "abcd"),
    file("b.wav", "abcd"),
    file("c.wav", "abce"),
    { ...file("d.png", ""), size: limit + 1 },
  ]);
  const r = await audit(
    [...assets.values()],
    new AbortController().signal,
    async () => ({ width: 1, height: 1 }),
    () => {},
  );
  assert.deepEqual(r.duplicates, [["Assets/a.wav", "Assets/b.wav"]]);
  assert.deepEqual(r.skipped, ["Assets/d.png"]);
});
