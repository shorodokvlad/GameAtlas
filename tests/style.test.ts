import { test } from "node:test";
import assert from "node:assert/strict";

import { readFileSync, globSync } from "node:fs";

test("project text never introduces middle dots or bullet separators", () => {
  const paths = globSync(
    [
      "*",
      "{src,tests,scripts,docs,unity}/**/*",
      "src-tauri/*",
      "src-tauri/src/**/*",
    ],
    {
      exclude: [
        "scripts/roslyn/bin/**",
        "scripts/roslyn/obj/**",
        "node_modules/**",
        "src-tauri/target/**",
      ],
    },
  );
  const prohibited = new RegExp(
    "[" +
      String.fromCodePoint(183, 8226) +
      String.raw`]|&(?:middot|bull|bullet|centerdot|#0*(?:183|8226)|#x0*(?:b7|2022));|\\(?:u0*(?:00b7|2022)|xB7|u\{0*(?:b7|2022)\})`,
    "i",
  );
  const errors: string[] = [];
  for (const path of paths) {
    if (
      !/\.(?:[cm]?[jt]sx?|rs|cs|asmdef|html|md|css|svg|toml|json|ya?ml|txt)$/i.test(
        path,
      )
    )
      continue;
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (prohibited.test(line)) errors.push(path + " line " + (i + 1));
      });
  }
  assert.deepEqual(errors, []);
});
