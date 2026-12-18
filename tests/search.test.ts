import { test } from "node:test";
import assert from "node:assert/strict";
import { scan } from "../src/indexer.ts";
import { newTask } from "../src/production.ts";
import {
  labels,
  records,
  search,
  defaults,
  empty,
  parseOrganization,
} from "../src/search.ts";
test("search combines words, tags and asset filters and keeps a unique GUID across renames", async () => {
  const org = empty(),
    guid = "a".repeat(32);
  org.marks["guid:" + guid] = {
    tags: labels(" Boss, boss , Boss "),
    favorite: true,
    collections: ["demo"],
  };
  const build = async (name: string) => {
    const { assets } = await scan(
      [name, name + ".meta"].map((n) => ({
        path: "Assets/" + n,
        size: 1,
        modified: 0,
        read: async () => new Blob(["guid: " + guid]),
      })),
    );
    return records(
      assets,
      {
        tasks: [{ ...newTask(), title: "Plan", description: "Boss" }],
        milestones: [],
      },
      {},
      { version: 1, cards: [], wires: [] },
    );
  };
  const f = {
    ...defaults,
    query: "boss",
    kind: "Images",
    favorite: true,
    collection: "demo",
    tag: "boss",
    relation: "No incoming",
  };
  assert.equal(search(await build("a.png"), f, org).length, 1);
  const rows = await build("b.png");
  assert.equal(
    search(rows, { ...f, query: "PNG boss" }, org)[0].title,
    "b.png",
  );
  assert.equal(
    search(rows, { ...defaults, scope: "Tasks", query: "boss" }, org).length,
    1,
  );
  assert.equal(search(rows, { ...f, relation: "Referenced" }, org).length, 0);
  org.saved.push({ name: "Boss", filters: f });
  assert.deepEqual(parseOrganization(JSON.stringify(org)), org);
  assert.throws(() => parseOrganization('{"marks":{},"saved":[{}]}'));
});
