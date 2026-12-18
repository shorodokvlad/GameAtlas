import {
  Palette as SearchPalette,
  Organize,
  useOrganization,
} from "./Search.tsx";
import type { Hit } from "./search.ts";
import { links as assetLinks } from "./production.ts";
import { Overview, remember, type Project } from "./Overview.tsx";
import { LayoutDashboard } from "lucide-react";
import { UnityView, AssetSelection } from "./UnityView.tsx";
import { PanelsTopLeft } from "lucide-react";
import { Production } from "./Production.tsx";
import { Columns3, ListPlus } from "lucide-react";
import { DesignView } from "./DesignView.tsx";
import { BookOpen } from "lucide-react";
import {
  desktop,
  nativeFolder,
  projects,
  revision,
  restore,
  persist,
  syncGit,
  type Saved,
} from "./desktop.ts";
import { Timeline, type Session } from "./Timeline.tsx";
import { History } from "lucide-react";
import { useMemo, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  Boxes,
  Image,
  Box,
  Clapperboard,
  FileCode,
  Music,
  Component,
  Palette,
  File,
  FolderOpen,
  Search,
  LayoutGrid,
  List,
  Network,
  RefreshCw,
  ShieldCheck,
  PanelRight,
  ArrowUpRight,
  Mountain,
  ChevronRight,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./styles.css";
import { scan, kinds, type Asset, type Index } from "./indexer.ts";
import { choose, knowledgePath, type Folder } from "./folder.ts";
import { demo } from "./demo.ts";
const icons = {
  Images: Image,
  Prefabs: Box,
  Scenes: Clapperboard,
  Scripts: FileCode,
  Audio: Music,
  Models: Component,
  Materials: Palette,
  Other: File,
};
const nameOf = (p: string) => p.split("/").pop()!;
function Preview({ a }: { a: Asset }) {
  const [url, set] = useState("");
  useEffect(() => {
    set("");
    if (!/\.(png|jpe?g|gif|bmp|webp|avif)$/i.test(a.path)) return;
    let active = true,
      url = "";
    a.read()
      .then((blob) => {
        if (active) set((url = URL.createObjectURL(blob)));
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [a.path, a.modified, a.size, a.read]);
  const Icon = icons[a.kind];
  return (
    <div className="preview">
      {url ? (
        <img alt="" src={url} onError={() => set("")} />
      ) : (
        <Icon size={42} />
      )}
    </div>
  );
}
function App() {
  const [folder, F] = useState(demo),
    [index, I] = useState<Index>(),
    [path, P] = useState(""),
    [kind, K] = useState("All assets"),
    [query, Q] = useState(""),
    [list, L] = useState(false),
    [page, V] = useState("Library"),
    [error, E] = useState(""),
    [limit, M] = useState(60),
    [busy, B] = useState(false);
  const [initialTask, linkTask] = useState("");
  const [session, save] = useState<Session>({ local: [] });
  const [recent, setRecent] = useState<string[]>([]);
  const [stored, setStored] = useState<Saved>();
  const [gitStatus, status] = useState("");
  const portfolio = useRef(new Map<Folder, Project>());
  const serial = useRef(0);
  const sessions = useRef(new WeakMap<Folder, Session>());
  const tick = useRef(-1);
  const lock = useRef(false);
  const engine = index?.engine ?? "Unity";
  const unity = engine === "Unity";
  async function load(
    open = false,
    auto = false,
    root?: string,
    project?: Project,
    stay = false,
  ) {
    if (lock.current) return;
    lock.current = true;
    if (!auto) B(true);
    try {
      const target = open
        ? (project?.folder ?? (await (desktop ? nativeFolder(root) : choose())))
        : folder;
      const files = await target.files();
      if (!files.length && target !== demo)
        throw Error("Choose a Unity, Godot or Unreal project root.");
      const next = await scan(
        files.filter((f) => f.path !== knowledgePath),
        auto ? index : undefined,
      );
      const source = files.find((f) => f.path === knowledgePath);
      const sameSource =
        source?.modified === index?.knowledge?.modified &&
        source?.size === index?.knowledge?.size;
      next.knowledge = auto && sameSource ? index?.knowledge : source;
      E("");
      if (
        auto &&
        index &&
        sameSource &&
        next.engine === index.engine &&
        next.cache.size === index.cache.size &&
        next.assets.size === index.assets.size &&
        next.version === index.version &&
        [...next.cache].every(
          ([p, c]) => index.cache.get(p)?.stamp === c.stamp,
        ) &&
        [...next.assets].every(
          ([p, c]) =>
            index.assets.get(p)?.modified === c.modified &&
            index.assets.get(p)?.size === c.size,
        )
      )
        return;
      if (open && target.root) {
        const [data, library] = await Promise.all([
          restore(target.root),
          projects(),
        ]);
        setStored(data);
        save({ local: data.local });
        setRecent(library);
        tick.current = -1;
      }
      const summary = remember(target, next);
      if (!target.root) {
        const id = portfolio.current.get(target)?.id ?? ++serial.current;
        portfolio.current.delete(target);
        portfolio.current.set(target, {
          folder: target,
          id,
          name: target.name,
          summary,
        });
        if (portfolio.current.size > 6)
          portfolio.current.delete(portfolio.current.keys().next().value!);
      }
      F(target);
      I(next);
      if (open || (index && next.engine !== index.engine)) {
        if (!target.root) {
          sessions.current.set(folder, session);
          save(sessions.current.get(target) ?? { local: [] });
        }
        P("");
        filter("All assets");
        if (stay) V("Overview");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) E(String(e));
    } finally {
      lock.current = false;
      B(false);
    }
  }
  useEffect(() => {
    if (!desktop) {
      void load();
      return;
    }
    projects()
      .then((list) => {
        setRecent(list);
        return load(!!list.length, false, list[0]);
      })
      .catch((e) => E(String(e)));
  }, []);
  useEffect(() => {
    if (!folder.live) return;
    const timer = folder.root
      ? setInterval(async () => {
          if (lock.current) return;
          try {
            const next = await revision();
            if (next !== tick.current && !lock.current) {
              tick.current = next;
              void load(false, true);
            }
          } catch (e) {
            E(String(e));
          }
        }, 700)
      : undefined;
    const id = setInterval(() => {
      if (!document.hidden) void load(false, true);
    }, 15000);
    return () => {
      clearInterval(id);
      clearInterval(timer);
    };
  }, [folder, index]);
  useEffect(() => {
    const root = folder.root;
    if (!root || !stored || !unity) return;
    let active = true,
      running = false;
    async function sync() {
      if (running) return;
      running = true;
      try {
        const result = await syncGit(root!, stored!, () => active);
        if (active) {
          if (result) setStored((prev) => prev && { ...prev, ...result });
          status(
            (result ?? stored!).git.length
              ? "Git synced"
              : "No commits under Assets",
          );
        }
      } catch (e) {
        if (active) status("Git unavailable — " + String(e).slice(0, 160));
      } finally {
        running = false;
      }
    }
    status("Checking Git…");
    void sync();
    const timer = setInterval(sync, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [folder.root, stored?.log, unity]);
  useEffect(() => {
    if (folder.root && stored)
      persist(folder.root, { ...stored, local: session.local }).catch((e) =>
        E("History could not be saved. " + String(e)),
      );
  }, [folder.root, stored, session.local]);
  function filter(k: string) {
    K(k);
    Q("");
    M(60);
    V("Library");
    P("");
  }
  const all = Array.from(index?.assets.values() ?? []);
  const shown = all.filter(
    (a) =>
      (kind === "All assets" || a.kind === kind) &&
      a.path.toLowerCase().includes(query.toLowerCase()),
  );
  const current = shown.find((a) => a.path === path) ?? shown[0];
  function follow(p: string) {
    K("All assets");
    Q("");
    P(p);
    M(60);
  }
  function links(paths: string[]) {
    return paths.map((p) => {
      const Icon = icons[index!.assets.get(p)!.kind];
      return (
        <button key={p} title={p} className="link" onClick={() => follow(p)}>
          <Icon />
          <span>{nameOf(p)}</span>
          <ArrowUpRight />
        </button>
      );
    });
  }
  const workspace = [
    ["Overview", LayoutDashboard],
    ["Library", Boxes],
    ["Production", Columns3],
    ["Design document", BookOpen],
    ["Unity Editor", PanelsTopLeft],
    ["Development history", History],
  ] as const;
  const available = workspace
    .map(([name]) => name)
    .filter((name) => unity || name !== "Unity Editor");
  const organization = useOrganization(folder);
  const ids = useMemo(
    () => (index ? assetLinks(index.assets).byPath : new Map<string, string>()),
    [index],
  );
  const [searching, palette] = useState(false),
    [target, setTarget] = useState<{ page: string; hit: Hit; seq: number }>();
  useEffect(() => {
    if (target && target.page !== page) setTarget(undefined);
  }, [page, target]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey
      ) {
        e.preventDefault();
        if (!busy && index && !document.querySelector("dialog[open]"))
          palette(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [busy, index]);
  function jumpTo(hit: Hit) {
    linkTask("");
    if (hit.asset) {
      follow(hit.asset.path);
      V("Library");
      return;
    }
    if (hit.scope === "Commands") {
      if (hit.title === "Library") {
        filter("All assets");
        return;
      }
      V(hit.title);
      return;
    }
    const next = hit.scope === "Design" ? "Design document" : "Production";
    setTarget((old) => ({ page: next, hit, seq: (old?.seq ?? 0) + 1 }));
    V(next);
  }
  return (
    <>
      {searching && index && (
        <SearchPalette
          folder={folder}
          assets={index.assets}
          store={organization}
          pages={available}
          choose={jumpTo}
          close={() => palette(false)}
        />
      )}
      <header>
        <strong>
          <Layers />
          GameAtlas
        </strong>
        <div className="crumb">
          {folder.name}
          <ChevronRight />
          {page}
        </div>
        {desktop && recent.length > 0 && (
          <select
            className="recent"
            aria-label="Recent projects"
            disabled={busy}
            value={folder.root ?? ""}
            onChange={(e) => void load(true, false, e.target.value)}
          >
            {!folder.root && (
              <option value="" disabled>
                Recent projects
              </option>
            )}
            {recent.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}
        <button
          title="Refresh"
          disabled={busy}
          onClick={() => load(!folder.live && folder !== demo)}
        >
          <RefreshCw />
        </button>
        <button className="primary" disabled={busy} onClick={() => load(true)}>
          <FolderOpen />
          Open project
        </button>
      </header>
      <div className="frame">
        <nav>
          <section>
            <Mountain />
            <div>
              <b>{folder.name}</b>
              <small>
                {engine} {index?.version}
              </small>
            </div>
            {folder === demo && <em>DEMO</em>}
          </section>
          <label>Workspace</label>
          <button
            aria-label="Search project"
            disabled={!index || busy}
            onClick={() => palette(true)}
          >
            <Search />
            Search
            <small>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</small>
          </button>
          {workspace.map(([v, Icon]) => {
            if (!available.includes(v)) return null;
            return (
              <button
                key={v}
                className={page === v ? "active" : ""}
                onClick={() => {
                  linkTask("");
                  V(v);
                }}
              >
                <Icon />
                {v}
              </button>
            );
          })}
          <hr />
          <label>Asset types</label>
          {["All assets", ...kinds].map((k) => {
            const Icon =
              k === "All assets" ? Layers : icons[k as Asset["kind"]];
            return (
              <button
                key={k}
                className={kind === k && page === "Library" ? "active" : ""}
                onClick={() => filter(k)}
              >
                <Icon />
                {k}
                <small>
                  {k === "All assets"
                    ? all.length
                    : all.filter((a) => a.kind === k).length}
                </small>
              </button>
            );
          })}
          <footer>
            <ShieldCheck />
            {folder.live
              ? "Auto-refresh enabled"
              : folder === demo
                ? "Local demo"
                : "Local snapshot"}
          </footer>
        </nav>
        <main key={page + kind}>
          {error && <p role="alert">{error}</p>}
          <h1>
            {page === "Library" ? "Asset library" : page}{" "}
            <small>{page === "Library" ? shown.length : null}</small>
          </h1>
          {page === "Overview" && index ? (
            <Overview
              key={folder.root ?? portfolio.current.get(folder)?.id}
              folder={folder}
              index={index}
              session={session}
              git={unity ? (stored?.git ?? []) : []}
              go={(v) => {
                linkTask("");
                V(v);
              }}
              filter={filter}
              open={(p) => {
                follow(p);
                V("Library");
              }}
              projects={
                folder.root
                  ? recent.map((root) => ({
                      root,
                      name: root.split("/").pop()!,
                    }))
                  : [...portfolio.current.values()].reverse()
              }
              switchTo={(p) => void load(true, false, p.root, p, true)}
              add={() => void load(true, false, undefined, undefined, true)}
            />
          ) : page === "Unity Editor" ? (
            <UnityView key={folder.root} root={folder.root} />
          ) : page === "Production" && index ? (
            <Production
              key={JSON.stringify([folder.root ?? folder.name, target?.seq])}
              focus={target?.hit}
              folder={folder}
              index={index}
              Preview={Preview}
              initial={initialTask}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Design document" && index ? (
            <DesignView
              knowledge={index.knowledge}
              key={JSON.stringify([folder.root ?? folder.name, target?.seq])}
              initial={target?.hit.id}
              folder={folder}
              assets={index.assets}
              Preview={Preview}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Development history" && index ? (
            <Timeline
              index={index}
              demo={folder === demo}
              native={
                folder.root
                  ? { git: stored?.git ?? [], status: gitStatus }
                  : undefined
              }
              session={session}
              save={save}
            />
          ) : (
            <>
              <div className="tools">
                <div className="search">
                  <Search />
                  <input
                    aria-label="Search assets"
                    type="search"
                    placeholder="Search assets by name or path…"
                    value={query}
                    onChange={(e) => {
                      Q(e.target.value);
                      M(60);
                    }}
                  />
                </div>
                <div className="toggle">
                  <button
                    title="Grid"
                    aria-pressed={!list}
                    onClick={() => L(false)}
                  >
                    <LayoutGrid />
                  </button>
                  <button
                    title="List"
                    aria-pressed={list}
                    onClick={() => L(true)}
                  >
                    <List />
                  </button>
                </div>
              </div>
              {!current ? (
                <p>
                  {busy ? "Scanning…" : "No matching assets."}{" "}
                  <button onClick={() => filter("All assets")}>
                    Show all assets
                  </button>
                </p>
              ) : (
                <>
                  <div className={list ? "rows" : "grid"}>
                    {shown.slice(0, limit).map((a) => (
                      <button
                        key={a.path}
                        title={a.path}
                        aria-pressed={current === a}
                        className="card"
                        onClick={() => P(a.path)}
                      >
                        <Preview a={a} />
                        <div className="caption">
                          <span>{nameOf(a.path)}</span>
                          <small title="Used by">
                            <Network />
                            {a.usedBy.length}
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                  {shown.length > limit && (
                    <button onClick={() => M(limit + 60)}>Load more</button>
                  )}
                </>
              )}
            </>
          )}
        </main>
        {current && page === "Library" && (
          <aside key={current.path}>
            <h3>
              <PanelRight />
              Inspector
            </h3>
            <Preview a={current} />
            <h2>{nameOf(current.path)}</h2>
            <p>{current.path}</p>
            <Organize store={organization} id={ids.get(current.path)!} />
            {unity && folder.root && (
              <AssetSelection root={folder.root} path={current.path} />
            )}
            <button
              className="outline"
              onClick={() => {
                linkTask(current.path);
                V("Production");
              }}
            >
              <ListPlus />
              Create task
            </button>
            <hr />
            <div className="meta">
              Type <b>{current.kind}</b>
            </div>
            <div className="meta">
              Size{" "}
              <b>
                {current.size < 1024
                  ? current.size + " B"
                  : (current.size / 1024).toFixed(1) + " KB"}
              </b>
            </div>
            {unity ? (
              <p>
                GUID
                <br />
                {current.guid ?? "Unavailable"}
              </p>
            ) : (
              <>
                <p>
                  {engine === "Godot" ? "res://" : ""}
                  {current.path}
                </p>
                {engine === "Unreal" && (
                  <p>
                    File inventory only. Unreal package references are
                    unavailable.
                  </p>
                )}
                {current.declarations && (
                  <details open>
                    <summary>GDScript ({current.declarations.length})</summary>
                    {current.declarations.slice(0, 60).map((d) => (
                      <p key={d.line}>
                        {d.kind} {d.name} / line {d.line}
                      </p>
                    ))}
                  </details>
                )}
              </>
            )}
            <hr />
            <label>Used by ({current.usedBy.length})</label>
            {links(current.usedBy)}
            <label>References ({current.uses.length})</label>
            {links(current.uses)}
          </aside>
        )}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
