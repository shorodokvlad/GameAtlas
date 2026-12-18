import { useEffect, useMemo, useRef, useState } from "react";
import { Star, Search, X, Bookmark, ArrowUpRight } from "lucide-react";
import { readNotes } from "./DesignView.tsx";
import { readPlan } from "./Production.tsx";
import { readBlueprint } from "./Blueprints.tsx";
import { demo } from "./demo.ts";
import { groups } from "./content.ts";
import { links } from "./production.ts";
import { kinds, type Asset } from "./indexer.ts";
import type { Folder } from "./folder.ts";
import {
  blankMark,
  labels,
  records,
  search,
  defaults,
  empty,
  parseOrganization,
  type Mark,
  type Organization,
  type Filters,
  type Hit,
} from "./search.ts";
import "./search.css";
const memory = new WeakMap<Folder, Organization>();
function key(folder: Folder) {
  return folder.root || folder === demo
    ? "atlas.search.v1:" + (folder.root ?? "demo")
    : "";
}
function read(folder: Folder) {
  try {
    const cached = memory.get(folder);
    if (cached) return { data: cached };
    const k = key(folder),
      value = k && localStorage.getItem(k);
    return { data: value ? parseOrganization(value) : empty() };
  } catch {
    return { data: empty(), failed: true };
  }
}
export function useOrganization(folder: Folder) {
  const [, refresh] = useState(0);
  const start = useMemo(() => read(folder), [folder]);
  const [failed, F] = useState<Folder>();
  const data = memory.get(folder) ?? start.data;
  function update(next: Organization) {
    memory.set(folder, next);
    refresh((n) => n + 1);
    if (key(folder) && !start.failed)
      try {
        localStorage.setItem(key(folder), JSON.stringify(next));
        F(undefined);
      } catch {
        F(folder);
      }
  }
  function mark(id: string, patch: Partial<Mark>) {
    const m = { ...(data.marks[id] ?? blankMark), ...patch };
    const marks = { ...data.marks };
    if (!m.favorite && !m.tags.length && !m.collections.length)
      delete marks[id];
    else marks[id] = m;
    update({ ...data, marks });
  }
  return {
    data,
    mark,
    update,
    warning:
      start.failed || failed === folder
        ? "Storage unavailable. Edits are in memory only."
        : !key(folder)
          ? "Session only. Export before closing."
          : "",
  };
}
type Store = ReturnType<typeof useOrganization>;
export function Organize({ id, store }: { id: string; store: Store }) {
  const m = store.data.marks[id] ?? blankMark;
  return (
    <details className="organize">
      <summary>Organize asset</summary>
      <button
        aria-pressed={m.favorite}
        onClick={() => store.mark(id, { favorite: !m.favorite })}
      >
        <Star />
        Favorite
      </button>
      <form
        key={JSON.stringify([m.tags, m.collections])}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          store.mark(id, {
            tags: labels(String(f.get("tags"))),
            collections: labels(String(f.get("collections"))),
          });
        }}
      >
        <label>
          Tags
          <input name="tags" maxLength={200} defaultValue={m.tags.join(", ")} />
        </label>
        <label>
          Collections
          <input
            name="collections"
            maxLength={200}
            defaultValue={m.collections.join(", ")}
          />
        </label>
        <small>Separate names with commas.</small>
        <button type="submit">Save labels</button>
      </form>
      {store.warning && <small>{store.warning}</small>}
    </details>
  );
}
export function Palette({
  folder,
  assets,
  store,
  pages,
  choose,
  close,
}: {
  folder: Folder;
  assets: Map<string, Asset>;
  store: Store;
  pages: string[];
  choose: (hit: Hit) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [filters, F] = useState<Filters>(defaults),
    [cursor, C] = useState(0),
    [limit, L] = useState(40),
    [name, N] = useState(""),
    [error, E] = useState(""),
    [pending, P] = useState<Organization>();
  const { data } = store;
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    input.current?.focus();
    return () => d.close();
  }, []);
  const index = useMemo(() => {
    const failed: string[] = [];
    function get<T>(name: string, fn: () => T, fallback: T) {
      try {
        return fn();
      } catch {
        failed.push(name);
        return fallback;
      }
    }
    const plan = get("Production", () => readPlan(folder, assets), {
      tasks: [],
      milestones: [],
    });
    const notes = get("Design", () => readNotes(folder), {});
    const blueprint = get(
      "Blueprints",
      () => readBlueprint(folder, links(assets).byPath),
      { version: 1, cards: [], wires: [] },
    );
    return { rows: records(assets, plan, notes, blueprint), failed };
  }, [folder, assets]);
  const commands = useMemo(
    () =>
      pages.map((title): Hit => ({
        scope: "Commands",
        title,
        id: title,
        detail: "Go to workspace",
        terms: "go to",
      })),
    [pages],
  );
  const hits = useMemo(
    () => search([...index.rows, ...commands], filters, data),
    [index, commands, filters, data],
  );
  const shown = hits.slice(0, limit);
  const active = Math.min(cursor, shown.length - 1);
  function change(patch: Partial<Filters>) {
    dialog.current?.querySelector(".findList")?.scrollTo(0, 0);
    F({ ...filters, ...patch });
    C(0);
    L(40);
  }
  function select(
    field: keyof Filters,
    title: string,
    values: readonly string[],
  ) {
    return (
      <select
        value={String(filters[field])}
        aria-label={title}
        onChange={(e) => change({ [field]: e.target.value })}
      >
        <option value="">{title}</option>
        {[...new Set([...values, String(filters[field])])]
          .filter(Boolean)
          .map((v) => (
            <option key={v}>{v}</option>
          ))}
      </select>
    );
  }
  function jump(hit: Hit) {
    dialog.current?.close();
    close();
    choose(hit);
  }
  const marks = Object.values(data.marks);
  const names = (k: "tags" | "collections") =>
    [...new Set(marks.flatMap((m) => m[k]))].sort();
  return (
    <dialog
      className="palette"
      ref={dialog}
      onCancel={close}
      aria-label="Project search"
    >
      <div className="findBar">
        <Search />
        <input
          ref={input}
          aria-controls="project-results"
          aria-activedescendant={
            active >= 0 ? "project-result-" + active : undefined
          }
          aria-label="Search project"
          placeholder="Search files, tasks, design notes or commands"
          maxLength={200}
          value={filters.query}
          onChange={(e) => change({ query: e.target.value })}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && shown[active]) {
              e.preventDefault();
              jump(shown[active]);
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key) && shown.length) {
              e.preventDefault();
              const n =
                (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) %
                shown.length;
              C(n);
              dialog.current
                ?.querySelectorAll(".hit")
                [n]?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <button aria-label="Close search" onClick={close}>
          <X />
        </button>
      </div>
      <div className="findBody">
        <div className="findFilters">
          {select("scope", "All results", [
            "Assets",
            "Tasks",
            "Milestones",
            "Design",
            "Blueprints",
            "Commands",
          ])}
          {select("kind", "All types", kinds)}
          {select("group", "All categories", groups)}
          {select("relation", "All references", [
            "Unresolved",
            "Referenced",
            "No incoming",
          ])}
          {select("tag", "All tags", names("tags"))}
          {select("collection", "All collections", names("collections"))}
          <button
            aria-pressed={filters.favorite}
            onClick={() => change({ favorite: !filters.favorite })}
          >
            <Star />
            Favorites
          </button>
          <button
            onClick={() => {
              change(defaults);
              N("");
              input.current?.focus();
            }}
          >
            Clear filters
          </button>
        </div>
        <div className="findSaved">
          {data.saved.map((s) => (
            <span key={s.name}>
              <button
                onClick={() => {
                  change(s.filters);
                  N(s.name);
                  input.current?.focus();
                }}
              >
                <Bookmark />
                {s.name}
              </button>
              <button
                aria-label={"Delete search " + s.name}
                onClick={() =>
                  store.update({
                    ...data,
                    saved: data.saved.filter((x) => x !== s),
                  })
                }
              >
                <X />
              </button>
            </span>
          ))}
        </div>
        <details>
          <summary>Save search and manage labels</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              store.update({
                ...data,
                saved: [
                  ...data.saved.filter((s) => s.name !== name.trim()),
                  { name: name.trim(), filters },
                ],
              });
              N("");
            }}
          >
            <input
              aria-label="Search name"
              placeholder="Search name"
              value={name}
              onChange={(e) => N(e.target.value)}
              maxLength={60}
            />
            <button disabled={!name.trim()}>
              {data.saved.some((s) => s.name === name.trim())
                ? "Update search"
                : "Save search"}
            </button>
          </form>
          <small>
            Use Organize asset in the library inspector to edit tags and
            collections. Asset filters restrict results to files.
          </small>
          {!key(folder) && (
            <>
              <button
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(data)], {
                      type: "application/json",
                    }),
                  );
                  a.download = "organization.gameatlas.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                Export organization
              </button>
              <label>
                Import organization
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      if (file.size > 8388608) throw Error();
                      P(parseOrganization(await file.text()));
                      E("");
                    } catch {
                      P(undefined);
                      E("Choose a valid organization file up to 8 MiB.");
                    }
                  }}
                />
              </label>
              {pending && (
                <p>
                  Replace all labels, favorites and saved searches for{" "}
                  {folder.name}?{" "}
                  <button
                    onClick={() => {
                      store.update(pending);
                      P(undefined);
                    }}
                  >
                    Replace organization
                  </button>
                  <button onClick={() => P(undefined)}>Cancel</button>
                </p>
              )}
            </>
          )}
        </details>
        {store.warning && <small>{store.warning}</small>}
        {error && <p role="alert">{error}</p>}
        {index.failed.length > 0 && (
          <p>Unavailable / {index.failed.join(", ")}</p>
        )}
        <div className="findCount" role="status">
          {hits.length} results{" "}
          <small>↑ ↓ Navigate / Enter Open / Esc Close</small>
        </div>
        <div className="findList" id="project-results">
          {shown.map((h, i) => {
            const m = h.asset ? data.marks[h.id] : undefined;
            return (
              <div
                key={h.scope + h.id}
                className={"hit" + (i === active ? " highlighted" : "")}
              >
                <button id={"project-result-" + i} onClick={() => jump(h)}>
                  <span>{h.scope}</span>
                  <div>
                    <b>{h.title || "Untitled"}</b>
                    <small>{h.detail.slice(0, 250)}</small>
                    {m && (
                      <small>{[...m.tags, ...m.collections].join(", ")}</small>
                    )}
                  </div>
                  <ArrowUpRight />
                </button>
                {h.asset && (
                  <button
                    aria-label={"Favorite " + h.title}
                    aria-pressed={!!m?.favorite}
                    onClick={() => store.mark(h.id, { favorite: !m?.favorite })}
                  >
                    <Star />
                  </button>
                )}
              </div>
            );
          })}
          {!hits.length && (
            <p>No matches. Try fewer words or clear the asset filters.</p>
          )}
          {shown.length < hits.length && (
            <button onClick={() => L(limit + 40)}>More results</button>
          )}
        </div>
      </div>
    </dialog>
  );
}
