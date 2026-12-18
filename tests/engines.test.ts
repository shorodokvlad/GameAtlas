import { test } from "node:test";
import assert from "node:assert/strict";
import { scan } from "../src/indexer.ts";
import { inventory } from "../src/world.ts";
import { detect } from "../src/engines.ts";
function file(path: string, text = "", modified = 0) {
  return {
    path,
    size: text.length,
    modified,
    read: async () => new Blob([text]),
  };
}
test("Godot links scenes, resources and literal GDScript loads with refreshed reverse edges", async () => {
  const files = [
    file("project.godot", 'config/features=PackedStringArray("4.4", "Mobile")'),
    file(
      "World.tscn",
      '[ext_resource type="Script" path="res://Actors/Hero.gd" id="1"]',
    ),
    file(
      "Actors/Hero.gd",
      `class_name Hero
extends CharacterBody2D
signal hit
@export var speed = 5
func jump():
 var a = preload("../Gem.tres")
 # load("res://ignored.png")
 var x = 'load("res://ignored.png")'
 load("res://missing.png")
 load("res://dynamic" + suffix)
 """func ignore():
 load("ignored")"""
`,
    ),
    file("Gem.tres", '[ext_resource path="res://Art/Gem.png"]'),
    file("Art/Gem.png"),
    file(".godot/cached.png"),
    file("build/out.png"),
    file("private.txt"),
  ];
  const a = await scan(files);
  assert.equal(a.engine, "Godot");
  assert.equal(a.version, "4.4");
  assert.equal(a.assets.size, 4);
  const script = a.assets.get("Actors/Hero.gd")!;
  assert.deepEqual(
    script.declarations?.map((d) => d.name),
    ["Hero", "CharacterBody2D", "hit", "speed", "jump"],
  );
  assert.deepEqual(script.unknown, ["missing.png"]);
  assert.deepEqual(script.usedBy, ["World.tscn"]);
  assert.equal(inventory(a.assets.get("World.tscn")!, a.assets).length, 3);
  const b = await scan([...files, file("missing.png")], a);
  assert.deepEqual(b.assets.get("missing.png")?.usedBy, ["Actors/Hero.gd"]);
  const c = await scan(
    files.map((f) =>
      f.path === script.path ? file(f.path, "func run():", 2) : f,
    ),
    b,
  );
  assert.equal(c.assets.get(script.path)?.declarations?.[0].name, "run");
  assert.deepEqual(c.assets.get("Gem.tres")?.usedBy, []);
});
test("Unreal indexes maps, source and binary packages without parsing binaries", async () => {
  const a = await scan([
    file("Demo.uproject", '{"EngineAssociation":"5.6"}'),
    file("Content/Lobby.umap"),
    file("Source/Hero.cpp"),
    file("Content/Hero.uasset"),
    file("Intermediate/Foo.cpp"),
    file("Saved/Test.png"),
    file("Content/../private.png"),
  ]);
  assert.equal(a.engine, "Unreal");
  assert.equal(a.version, "5.6");
  assert.deepEqual(
    [...a.assets.values()].map((a) => a.kind),
    ["Other", "Scenes", "Scripts"],
  );
  assert.equal(a.warnings.length, 0);
  assert.equal(
    detect(["Nested/project.godot", "Assets/Scene.unity"])?.name,
    "Unity",
  );
});
