import { Systems } from "./Systems";
import type { Source } from "./indexer.ts";
import { useMemo, useState, type ComponentType } from "react";
import { BookOpen, Download, ArrowUpRight } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import type { Asset } from "./indexer.ts";
import type { Folder } from "./folder.ts";
import { demo } from "./demo.ts";
import { groups } from "./content.ts";
import {
  blank,
  documentEntries,
  facts,
  markdown,
  stages,
  type Notes,
  type Note,
} from "./design.ts";
import "./design.css";
const sessions = new WeakMap<Folder, Notes>();
export function readNotes(folder: Folder): Notes {
  const current = sessions.get(folder);
  if (current) return current;
  if (!folder.root && folder !== demo) return {};
  return JSON.parse(
    localStorage.getItem("atlas.design.v1:" + (folder.root ?? "sample")) ??
      "{}",
  );
}
export function DesignView({
  knowledge,
  initial = "",
  folder,
  assets,
  Preview,
  open,
}: {
  knowledge?: Source;
  initial?: string;
  folder: Folder;
  assets: Map<string, Asset>;
  Preview: ComponentType<{ a: Asset }>;
  open: (path: string) => void;
}) {
  const [systems, show] = useState(false);
  const entries = useMemo(() => documentEntries(assets), [assets]);
  const key =
    folder.root || folder === demo
      ? "atlas.design.v1:" + (folder.root ?? "sample")
      : "";
  const [notes, setNotes] = useState<Notes>(() => {
    try {
      return readNotes(folder);
    } catch {
      return {};
    }
  });
  const [selected, select] = useState(initial),
    [query, Q] = useState(""),
    [filter, F] = useState(""),
    [include, N] = useState(false),
    [error, E] = useState(""),
    [limit, M] = useState(80);
  const byPath = useMemo(
    () => new Map(entries.map((e) => [e.asset.path, e])),
    [entries],
  );
  const matches = entries.filter(
    (e) =>
      (!filter || (notes[e.id] ?? blank).status === filter) &&
      (e.asset.path + " " + e.group + " " + (notes[e.id]?.description ?? ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const entry =
    entries.find((e) => e.id === selected) ??
    (selected === "overview" ? undefined : matches[0]);
  const id = entry?.id ?? "overview";
  const note = notes[id] ?? blank;
  function edit(change: Partial<Note>) {
    const updated = { ...notes, [id]: { ...note, ...change } };
    select(id);
    setNotes(updated);
    sessions.set(folder, updated);
    if (key)
      try {
        localStorage.setItem(key, JSON.stringify(updated));
        E("");
      } catch {
        E("Could not save locally. Export before closing this project.");
      }
  }
  async function download() {
    const text = markdown(folder.name, entries, notes, include);
    if (folder.root) {
      try {
        await invoke("save_design", { text });
      } catch (e) {
        E(String(e));
      }
      return;
    }
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/markdown;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Game-design.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const done = entries.filter((e) =>
    ["Implemented", "Verified"].includes(notes[e.id]?.status ?? ""),
  ).length;
  return (
    <div className="design">
      <div className="knowledgeTabs">
        <button aria-pressed={!systems} onClick={() => show(false)}>
          Profiles
        </button>
        <button aria-pressed={systems} onClick={() => show(true)}>
          Systems
        </button>
      </div>
      {systems ? (
        <Systems source={knowledge} assets={assets} open={open} />
      ) : (
        <>
          <div className="docBar">
            <div>
              <b>
                {done} / {entries.length} implemented or verified
              </b>
              <progress value={done} max={entries.length || 1} />
            </div>
            <label>
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => N(e.target.checked)}
              />
              Include development notes
            </label>
            <button className="primary" onClick={download}>
              <Download />
              Export Markdown
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="book">
            <div className="chapters">
              <button aria-pressed={!entry} onClick={() => select("overview")}>
                <BookOpen />
                Project overview
              </button>
              <input
                className="search"
                aria-label="Find profiles"
                type="search"
                placeholder="Find profiles…"
                value={query}
                onChange={(e) => {
                  Q(e.target.value);
                  select("");
                  M(80);
                }}
              />
              <select
                aria-label="Filter by status"
                value={filter}
                onChange={(e) => {
                  F(e.target.value);
                  select("");
                  M(80);
                }}
              >
                <option value="">All statuses</option>
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {groups.map((g) => {
                const members = matches
                  .slice(0, limit)
                  .filter((e) => e.group === g);
                return members.length ? (
                  <div key={g}>
                    <label>{g}</label>
                    {members.map((e) => (
                      <button
                        key={e.id}
                        title={e.asset.path}
                        aria-pressed={e === entry}
                        onClick={() => select(e.id)}
                      >
                        <span>{e.title}</span>
                        <small title={notes[e.id]?.status ?? "Unreviewed"}>
                          {notes[e.id]?.status ?? "Unreviewed"}
                        </small>
                      </button>
                    ))}
                  </div>
                ) : null;
              })}
              {!matches.length && <p>No matching profiles.</p>}
              {matches.length > limit && (
                <button onClick={() => M(limit + 80)}>Load more</button>
              )}
            </div>
            <article key={id}>
              <div className="profile">
                {entry ? (
                  <Preview a={entry.image ?? entry.asset} />
                ) : (
                  <BookOpen />
                )}
                <div>
                  <small>{entry?.group ?? "Project overview"}</small>
                  <h2>{entry?.title ?? folder.name}</h2>
                  {entry && (
                    <button
                      className="source"
                      onClick={() => open(entry.asset.path)}
                    >
                      {entry.asset.path}
                      <ArrowUpRight />
                    </button>
                  )}
                </div>
              </div>
              {entry && (
                <>
                  <label htmlFor="stage">Implementation status</label>
                  <select
                    id="stage"
                    value={note.status}
                    onChange={(e) =>
                      edit({ status: e.target.value as Note["status"] })
                    }
                  >
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </>
              )}
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                rows={4}
                value={note.description}
                placeholder={
                  entry
                    ? "Describe its role in the game…"
                    : "Describe the game, its audience and core loop…"
                }
                onChange={(e) => edit({ description: e.target.value })}
              />
              <label htmlFor="internal">Development notes</label>
              <textarea
                id="internal"
                rows={3}
                value={note.notes}
                placeholder="Decisions, tasks and open questions…"
                onChange={(e) => edit({ notes: e.target.value })}
              />
              <p>
                {key
                  ? "Edits save on this device."
                  : "Session only. Export before reloading or switching projects."}
              </p>
              {entry ? (
                facts(entry).map(([label, paths]) =>
                  paths.length ? (
                    <details
                      key={label}
                      open={label === "Scenes" || label === "Scene contents"}
                    >
                      <summary>
                        {label} ({paths.length})
                      </summary>
                      {paths.map((p) => {
                        const other = byPath.get(p);
                        return (
                          <button
                            key={p}
                            title={p}
                            className="source"
                            onClick={() => (other ? select(other.id) : open(p))}
                          >
                            {p}
                            <ArrowUpRight />
                          </button>
                        );
                      })}
                    </details>
                  ) : null,
                )
              ) : (
                <p>
                  Profiles are generated from the project catalog. Status is
                  assigned manually. Markdown includes the full catalog
                  regardless of filters.
                </p>
              )}
            </article>
          </div>
        </>
      )}
    </div>
  );
}
