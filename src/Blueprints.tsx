import { useEffect, useMemo, useState, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  MarkerType,
} from "@xyflow/react";
import { Plus, Undo2 } from "lucide-react";
import {
  boards,
  card,
  example,
  connect,
  parseBlueprint,
  curve,
  compareTarget,
  type Blueprint,
  type Board,
  type Card,
} from "./blueprint.ts";
import { links } from "./production.ts";
import { demo } from "./demo.ts";
import { saveBlueprint } from "./desktop.ts";
import { inspectGameplay } from "./gameplay.ts";
import type { Asset } from "./indexer.ts";
import type { Folder } from "./folder.ts";
import "./blueprints.css";
const cache = new WeakMap<Folder, Blueprint>();
const labels = {
  Skills: "Skill points",
  Quests: "Reward",
  Dialogue: "",
  Crafting: "Unit price",
  Progression: "Base value",
};
const fmt = (n: number) => Number(n.toFixed(2)).toLocaleString();
function Plot({
  item,
  edit,
}: {
  item: Card;
  edit: (patch: Partial<Card>) => void;
}) {
  const [level, L] = useState(10);
  const points = Array.from({ length: 50 }, (_, i) => curve(item, i + 1));
  const low = Math.min(...points),
    span = Math.max(...points) - low;
  const y = (n: number) => (span ? 240 - (210 * (n - low)) / span : 135);
  return (
    <div className="bpPlot">
      <h2>{item.title}</h2>
      <p>
        Level {level} / <b>{fmt(points[level - 1])}</b>
      </p>
      <svg
        viewBox="0 0 540 275"
        role="img"
        aria-label="Progression from level 1 to 50"
      >
        {[30, 100, 170, 240].map((v) => (
          <path key={v} d={"M25 " + v + "h490"} stroke="#354052" />
        ))}
        <polyline
          stroke="#65e7c4"
          fill="none"
          strokeWidth="3"
          points={points.map((v, i) => 25 + i * 10 + "," + y(v)).join(" ")}
        />
        <circle
          cx={25 + (level - 1) * 10}
          cy={y(points[level - 1])}
          r="7"
          fill="#ffcf83"
        />
      </svg>
      <label>
        Preview level
        <input
          type="range"
          min="1"
          max="50"
          value={level}
          onChange={(e) => L(+e.target.value)}
        />
      </label>
      <label>
        Growth per step ({item.growth})
        <input
          type="range"
          min="-50"
          max="100"
          step="0.5"
          value={item.growth}
          onChange={(e) => edit({ growth: +e.target.value })}
        />
      </label>
      <label>
        Exponent ({item.factor})
        <input
          type="range"
          min=".1"
          max="4"
          step=".1"
          value={item.factor}
          onChange={(e) => edit({ factor: +e.target.value })}
        />
      </label>
      <p>Base + growth × (level − 1) raised to the exponent</p>
    </div>
  );
}
export function readBlueprint(
  folder: Folder,
  byPath: Map<string, string>,
): Blueprint {
  const current = cache.get(folder);
  if (current) return current;
  const saved =
    (folder.root || folder === demo) &&
    localStorage.getItem("atlas.blueprints.v1:" + (folder.root ?? "demo"));
  const data: Blueprint = saved
    ? parseBlueprint(saved)
    : folder === demo
      ? example(byPath)
      : { version: 1, cards: [], wires: [] };
  cache.set(folder, data);
  return data;
}
export function Blueprints({
  initial = "",
  folder,
  assets,
  open,
}: {
  initial?: string;
  folder: Folder;
  assets: Map<string, Asset>;
  open: (path: string) => void;
}) {
  const { byId, byPath } = useMemo(() => links(assets), [assets]);
  const key =
    folder.root || folder === demo
      ? "atlas.blueprints.v1:" + (folder.root ?? "demo")
      : "";
  const [error, E] = useState("");
  const [stack, H] = useState<Blueprint[]>([]);
  const [data, D] = useState<Blueprint>(() => {
    try {
      return readBlueprint(folder, byPath);
    } catch {
      E("Saved blueprint unavailable. Export edits before leaving.");
      return { version: 1, cards: [], wires: [] };
    }
  });
  const [board, B] = useState<Board>(
      () => data.cards.find((c) => c.id === initial)?.board ?? "Skills",
    ),
    [selected, S] = useState(initial);
  const [pending, P] = useState<Blueprint>();
  const [scan, R] = useState<Awaited<ReturnType<typeof inspectGameplay>>>();
  const [drag, move] = useState<{
    id: string;
    position: { x: number; y: number };
  }>();
  const flow = useRef<(() => void) | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    R(undefined);
    inspectGameplay(assets, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted) R(result);
      })
      .catch((e) => {
        if (!abort.signal.aborted) E(String(e));
      });
    return () => abort.abort();
  }, [assets]);
  function save(next: Blueprint, undo = false) {
    if (!undo) H((h) => [...h.slice(-29), data]);
    cache.set(folder, next);
    D(next);
    E("");
    if (key)
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        E("Storage unavailable. Export before leaving.");
      }
  }
  const cards = data.cards.filter((c) => c.board === board);
  const item = cards.find((c) => c.id === selected) ?? cards[0];
  const wires = data.wires.filter((w) => cards.some((c) => c.id === w.from));
  const path = byId.get(item?.asset)?.path;
  const fields =
    scan?.results.filter((f) => f.path === path && f.kind === "value") ?? [];
  function edit(patch: Partial<Card>) {
    save({
      ...data,
      cards: data.cards.map((c) => (c === item ? { ...c, ...patch } : c)),
    });
  }
  function link(from: string, to: string) {
    try {
      save(connect(data, { from, to, label: board === "Crafting" ? "1" : "" }));
      S(from);
    } catch (e) {
      E(String(e));
    }
  }
  function fit() {
    setTimeout(() => flow.current?.(), 70);
  }
  const inputs = wires.filter((w) => w.to === item?.id);
  const cost = inputs.reduce(
    (sum, w) =>
      sum + Number(w.label) * cards.find((c) => c.id === w.from)!.value,
    0,
  );
  return (
    <div className="bp gameplay">
      <div className="gameActions">
        <small>
          {key
            ? "Saved locally in this app"
            : "Session only. Export before closing."}
        </small>
        <button
          disabled={!stack.length}
          onClick={() => {
            save(stack.at(-1)!, true);
            H(stack.slice(0, -1));
            fit();
          }}
        >
          <Undo2 />
          Undo
        </button>
        <label className="bpImport">
          Import blueprint
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 5 * 1024 * 1024)
                  throw Error("Maximum file size is 5 MiB.");
                P(parseBlueprint(await file.text()));
                E("");
              } catch (e) {
                P(undefined);
                E(String(e));
              }
            }}
          />
        </label>
        <button
          onClick={() =>
            saveBlueprint(JSON.stringify(data)).catch((e) => E(String(e)))
          }
        >
          Export blueprint
        </button>
      </div>
      {pending && (
        <p>
          Replace all boards with {pending.cards.length} imported nodes?{" "}
          <button
            onClick={() => {
              save(pending);
              P(undefined);
              S("");
              fit();
            }}
          >
            Replace boards
          </button>
          <button onClick={() => P(undefined)}>Cancel</button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="gameActions">
        {boards.map((b) => (
          <button
            key={b}
            aria-pressed={b === board}
            onClick={() => {
              B(b);
              S("");
              E("");
            }}
          >
            {b}
          </button>
        ))}
        <button
          className="primary"
          disabled={data.cards.length >= 150}
          onClick={() => {
            const c = card(
              board,
              "New " +
                {
                  Skills: "skill",
                  Quests: "quest",
                  Dialogue: "line",
                  Crafting: "item",
                  Progression: "curve",
                }[board],
              (cards.length % 3) * 255,
              Math.max(-160, ...cards.map((c) => c.y)) + 160,
            );
            save({ ...data, cards: [...data.cards, c] });
            S(c.id);
            fit();
          }}
        >
          <Plus />
          Add node
        </button>
      </div>
      {!item ? (
        <p>Add a node to start this board.</p>
      ) : (
        <div className="bpLayout">
          <div>
            {board === "Progression" ? (
              <Plot item={item} edit={edit} />
            ) : (
              <>
                <div className="graph">
                  <ReactFlow
                    key={board}
                    fitView
                    fitViewOptions={{ padding: 0.15, maxZoom: 1.2 }}
                    minZoom={0.05}
                    onInit={(instance) => {
                      flow.current = () =>
                        instance.fitView({ padding: 0.15, maxZoom: 1.2 });
                    }}
                    colorMode="dark"
                    deleteKeyCode={null}
                    nodes={cards.map((c) => ({
                      id: c.id,
                      position:
                        drag?.id === c.id ? drag.position : { x: c.x, y: c.y },
                      sourcePosition: Position.Right,
                      targetPosition: Position.Left,
                      className: c === item ? "focus" : "",
                      data: {
                        label: (
                          <div className="bpNode">
                            <small>
                              {board === "Dialogue"
                                ? "Speaker"
                                : labels[board] + " / " + c.value}
                            </small>
                            <strong>{c.title || "Untitled"}</strong>
                            {board === "Dialogue" && <span>{c.notes}</span>}
                          </div>
                        ),
                      },
                    }))}
                    edges={wires.map((w) => ({
                      id: JSON.stringify([w.from, w.to]),
                      source: w.from,
                      target: w.to,
                      label: w.label,
                      style: { stroke: "#76cdb8", strokeWidth: 2 },
                      markerEnd: {
                        type: MarkerType.ArrowClosed,
                        color: "#76cdb8",
                      },
                    }))}
                    onNodeClick={(_, n) => S(n.id)}
                    onNodeDrag={(_, n) =>
                      move({ id: n.id, position: n.position })
                    }
                    onNodeDragStop={(_, n) => {
                      move(undefined);
                      save({
                        ...data,
                        cards: data.cards.map((c) =>
                          c.id === n.id ? { ...c, ...n.position } : c,
                        ),
                      });
                    }}
                    onConnect={(e) => link(e.source, e.target)}
                  >
                    <Background />
                    <Controls showInteractive={false} />
                  </ReactFlow>
                </div>
                <p>
                  Drag nodes to arrange them. Connect the right handle to
                  another node’s left handle or use the inspector.
                </p>
              </>
            )}
            {board === "Skills" && (
              <p>
                Total skill cost / {fmt(cards.reduce((a, c) => a + c.value, 0))}{" "}
                points
              </p>
            )}
            {board === "Crafting" && inputs.length > 0 && (
              <p>
                Ingredient cost / {fmt(cost)} &nbsp; Margin per unit /{" "}
                {fmt(item.value - cost)}
              </p>
            )}
          </div>
          <section className="bpEdit">
            <label>
              Selected node
              <select value={item.id} onChange={(e) => S(e.target.value)}>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || "Untitled"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {board === "Dialogue" ? "Speaker" : "Node name"}
              <input
                maxLength={200}
                value={item.title}
                onChange={(e) => edit({ title: e.target.value })}
              />
            </label>
            {board !== "Dialogue" && (
              <label>
                {labels[board]}
                <input
                  type="number"
                  step="any"
                  value={item.value}
                  onChange={(e) =>
                    edit({
                      value: Math.max(-1e9, Math.min(1e9, +e.target.value)),
                    })
                  }
                />
              </label>
            )}
            <label>
              {board === "Dialogue" ? "Dialogue text" : "Notes"}
              <textarea
                maxLength={3000}
                value={item.notes}
                onChange={(e) => edit({ notes: e.target.value })}
              />
            </label>
            {board !== "Progression" && (
              <>
                <label>
                  Connect to
                  <select
                    value=""
                    onChange={(e) => link(item.id, e.target.value)}
                  >
                    <option value="" disabled>
                      Choose destination
                    </option>
                    {cards
                      .filter(
                        (c) =>
                          c !== item &&
                          !wires.some(
                            (w) => w.from === item.id && w.to === c.id,
                          ),
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                  </select>
                </label>
                {wires
                  .filter((w) => w.from === item.id)
                  .map((w) => {
                    const dest = cards.find((c) => c.id === w.to)!;
                    const step = scan?.steps.find(
                      (s) =>
                        s.from === path && s.to === byId.get(dest.asset)?.path,
                    );
                    return (
                      <div key={w.to}>
                        <label>
                          {board === "Crafting"
                            ? "Quantity"
                            : board === "Dialogue"
                              ? "Choice"
                              : "Condition"}{" "}
                          → {dest.title}
                          <input
                            maxLength={200}
                            type={board === "Crafting" ? "number" : "text"}
                            min="0"
                            value={w.label}
                            onChange={(e) =>
                              save({
                                ...data,
                                wires: data.wires.map((a) =>
                                  a === w
                                    ? {
                                        ...w,
                                        label:
                                          board === "Crafting"
                                            ? String(
                                                Math.min(
                                                  1e9,
                                                  Math.max(0, +e.target.value),
                                                ),
                                              )
                                            : e.target.value,
                                      }
                                    : a,
                                ),
                              })
                            }
                          />
                        </label>
                        {(board === "Skills" || board === "Quests") && scan && (
                          <p>
                            {step
                              ? "Reference found / " +
                                step.field +
                                " line " +
                                step.line
                              : "No matching reference detected"}
                          </p>
                        )}
                        <button
                          onClick={() =>
                            save({
                              ...data,
                              wires: data.wires.filter((a) => a !== w),
                            })
                          }
                        >
                          Disconnect
                        </button>
                      </div>
                    );
                  })}
              </>
            )}
            <h3>Implementation</h3>
            <label>
              Project asset
              <select
                value={item.asset}
                onChange={(e) => edit({ asset: e.target.value, field: "" })}
              >
                <option value="">Unlinked</option>
                {item.asset && !path && (
                  <option value={item.asset}>Missing asset</option>
                )}
                {Array.from(byId, ([id, a]) => (
                  <option key={id} value={id}>
                    {a.path}
                  </option>
                ))}
              </select>
            </label>
            {path && board !== "Dialogue" && (
              <label>
                Compare field
                <select
                  value={item.field}
                  onChange={(e) => edit({ field: e.target.value })}
                >
                  <option value="">Choose numeric field</option>
                  {Array.from(
                    new Set([item.field, ...fields.map((f) => f.name)]),
                  )
                    .filter(Boolean)
                    .map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                </select>
              </label>
            )}
            <p>
              {scan ? compareTarget(item, path, scan.results) : "Scanning…"}
            </p>
            {path && <button onClick={() => open(path)}>Open asset</button>}
            <button
              onClick={() => {
                save({
                  ...data,
                  cards: data.cards.filter((c) => c !== item),
                  wires: data.wires.filter(
                    (w) => w.from !== item.id && w.to !== item.id,
                  ),
                });
                S("");
              }}
            >
              Remove node
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
