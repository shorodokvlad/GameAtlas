import { KnowledgeView } from "./KnowledgeView.tsx";
import { graphFile } from "./knowledge.ts";
import { GitFork } from "lucide-react";
import { Team } from "./Team.tsx";
import { UsersRound } from "lucide-react";
import {
  Palette as SearchPalette,
  Organize,
  useOrganization,
} from "./Search.tsx";
import type { Hit } from "./search.ts";
import { links as assetLinks } from "./production.ts";
import { Overview, remember, type Project } from "./Overview.tsx";
import { LayoutDashboard } from "lucide-react";
import { GDScriptView } from "./GDScriptView.tsx";
import { AssetLab } from "./AssetLab.tsx";
import { Images } from "lucide-react";
import { Blueprints } from "./Blueprints.tsx";
import { Spline } from "lucide-react";
import { Playtests } from "./Playtests.tsx";
import { Timer } from "lucide-react";
import { GameplayView } from "./GameplayView.tsx";
import { Workflow } from "lucide-react";
import { UnityView, AssetSelection } from "./UnityView.tsx";
import { PanelsTopLeft } from "lucide-react";
import { ArchitectureView } from "./ArchitectureView.tsx";
import { Waypoints } from "lucide-react";
import { Production } from "./Production.tsx";
import { Columns3, ListPlus } from "lucide-react";
import { DesignView } from "./DesignView.tsx";
import { BookOpen } from "lucide-react";
import { Health } from "./Health.tsx";
import { Activity } from "lucide-react";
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
import { WorldView } from "./WorldView.tsx";
import { Graph } from "./NetworkView.tsx";
import { catalog, groups } from "./content.ts";
import { useMemo, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Gamepad2,
  Users,
  Skull,
  Swords,
  Package,
  MapPin,
  Zap,
  ChevronsUp,
  Settings,
  CircleHelp,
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
  ScanLine,
  ChevronRight,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./styles.css";
import { scan, kinds, type Asset, type Index } from "./indexer.ts";
import { choose, type Folder } from "./folder.ts";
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
  const [category, setCategory] = useState("All");
  const content = page === "Game content";
  const entries = useMemo(
    () =>
      content && index
        ? catalog(index.assets)
        : new Map<string, { group: string; reason: string; image?: Asset }>(),
    [content, index],
  );
  const [impactPath, setImpactPath] = useState("");
  const [initialTask, linkTask] = useState("");
  const [location, setLocation] = useState("");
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
        files.filter((f) => f.path !== graphFile),
        auto ? index : undefined,
      );
      next.graph = files.find((f) => f.path === graphFile);
      E("");
      if (
        auto &&
        index &&
        next.graph?.modified === index.graph?.modified &&
        next.graph?.size === index.graph?.size &&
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
        setLocation("");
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
  const counts = new Map<string, number>();
  for (const item of entries.values())
    counts.set(item.group, (counts.get(item.group) ?? 0) + 1);
  const shown = all.filter(
    (a) =>
      (content
        ? entries.has(a.path) &&
          (category === "All" || entries.get(a.path)?.group === category)
        : kind === "All assets" || a.kind === kind) &&
      a.path.toLowerCase().includes(query.toLowerCase()),
  );
  if (content)
    shown.sort(
      (a, b) =>
        Number(!!entries.get(b.path)?.image) -
        Number(!!entries.get(a.path)?.image),
    );
  const current = shown.find((a) => a.path === path) ?? shown[0];
  function follow(p: string) {
    if (content) V("Library");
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
  const pages: string[] = [
    "Overview",
    "Design map",
    "Library",
    "Production",
    "Team",
    "Game content",
    engine === "Godot" ? "GDScript" : "Gameplay analysis",
    "Playtests",
    "Asset lab",
    "Blueprints",
    "Design document",
    "Unity Editor",
    "World explorer",
    "Project graph",
    "Dependencies",
    "Development history",
    "Project health",
    "Scan report",
  ];
  const available = pages.filter(
    (v) =>
      unity ||
      ![
        "Unity Editor",
        "Gameplay analysis",
        "Playtests",
        "Project health",
      ].includes(v),
  );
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
    setImpactPath("");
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
      if (hit.title === "Game content") {
        setCategory("All");
        filter("All assets");
      }
      V(hit.title);
      return;
    }
    const next =
      hit.scope === "Design"
        ? "Design document"
        : hit.scope === "Blueprints"
          ? "Blueprints"
          : "Production";
    setTarget((old) => ({ page: next, hit, seq: (old?.seq ?? 0) + 1 }));
    V(next);
  }
  const warnings = index?.warnings ?? [];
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
          {pages.map((v, i) => {
            if (!available.includes(v)) return null;
            const Icon = [
              LayoutDashboard,
              GitFork,
              Boxes,
              Columns3,
              UsersRound,
              Gamepad2,
              Workflow,
              Timer,
              Images,
              Spline,
              BookOpen,
              PanelsTopLeft,
              MapPin,
              Waypoints,
              Network,
              History,
              Activity,
              ScanLine,
            ][i];
            return (
              <button
                key={v}
                className={page === v ? "active" : ""}
                onClick={() => {
                  if (v === "Game content") {
                    setCategory("All");
                    K("All assets");
                    Q("");
                    P("");
                    M(60);
                  } else if (content && current) P(current.path);
                  setImpactPath("");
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
            <small>
              {page === "Library" || content
                ? shown.length
                : page === "Scan report"
                  ? warnings.length
                  : null}
            </small>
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
          ) : page === "GDScript" && index ? (
            <GDScriptView
              assets={index.assets}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Gameplay analysis" && index ? (
            <GameplayView
              assets={index.assets}
              project={folder.name}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Playtests" ? (
            <Playtests key={folder.root ?? folder.name} folder={folder} />
          ) : page === "Unity Editor" ? (
            <UnityView key={folder.root} root={folder.root} />
          ) : page === "Project graph" && index ? (
            <ArchitectureView
              assets={index.assets}
              initial={impactPath}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Design map" && index ? (
            <KnowledgeView
              key={folder.root ?? folder.name}
              source={index.graph}
            />
          ) : page === "Team" && index ? (
            <Team
              folder={folder}
              assets={index.assets}
              initial={path}
              board={() => {
                linkTask("");
                V("Production");
              }}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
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
          ) : page === "Asset lab" && index ? (
            <AssetLab
              key={folder.root ?? folder.name}
              assets={index.assets}
              initial={path}
              root={folder.root}
              log={unity ? (stored?.log ?? "") : ""}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Blueprints" && index ? (
            <Blueprints
              key={JSON.stringify([folder.root ?? folder.name, target?.seq])}
              initial={target?.hit.id}
              folder={folder}
              assets={index.assets}
              open={(p) => {
                follow(p);
                V("Library");
              }}
            />
          ) : page === "Design document" && index ? (
            <DesignView
              key={JSON.stringify([folder.root ?? folder.name, target?.seq])}
              initial={target?.hit.id}
              folder={folder}
              assets={index.assets}
              Preview={Preview}
              open={(p) => {
                follow(p);
                V("Dependencies");
              }}
            />
          ) : page === "Project health" && index ? (
            <Health
              index={index}
              Preview={Preview}
              open={(p) => {
                follow(p);
                V("Dependencies");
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
          ) : page === "World explorer" && index ? (
            <WorldView
              path={location}
              setPath={setLocation}
              assets={index.assets}
              Preview={Preview}
              open={(p) => {
                follow(p);
                V("Dependencies");
              }}
            />
          ) : page === "Scan report" ? (
            <>
              <p>
                {all.length} assets, {warnings.length} scan warnings
              </p>
              {warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
              <h3>Unresolved references</h3>
              <p>
                {unity
                  ? "These may point to packages outside Assets."
                  : engine === "Godot"
                    ? "Literal targets missing from indexed resources. Dynamic paths and binary resources are not resolved."
                    : "Unreal binary package dependencies are not inspected."}
              </p>
              {all
                .filter((a) => a.unknown.length)
                .map((a) => (
                  <details key={a.path}>
                    <summary>{a.path}</summary>
                    {a.unknown.map((id) => (
                      <p key={id}>{id}</p>
                    ))}
                  </details>
                ))}
            </>
          ) : (
            <>
              {content && (
                <div className="categories">
                  {["All", ...groups].map((group, i) => {
                    const Icon = [
                      Layers,
                      Users,
                      Skull,
                      Swords,
                      Package,
                      MapPin,
                      Zap,
                      ChevronsUp,
                      Settings,
                      CircleHelp,
                    ][i];
                    return (
                      <button
                        key={group}
                        aria-pressed={category === group}
                        onClick={() => {
                          setCategory(group);
                          Q("");
                          P("");
                          M(60);
                        }}
                      >
                        <Icon />
                        {group}
                        <small>
                          {i ? (counts.get(group) ?? 0) : entries.size}
                        </small>
                      </button>
                    );
                  })}
                </div>
              )}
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
                {(page === "Library" || content) && (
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
                )}
              </div>
              {!current ? (
                <p>
                  {busy ? "Scanning…" : "No matching assets."}{" "}
                  <button onClick={() => filter("All assets")}>
                    Show all assets
                  </button>
                </p>
              ) : page === "Dependencies" ? (
                <Graph assets={index!.assets} root={current} follow={follow} />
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
                        <Preview a={entries.get(a.path)?.image ?? a} />
                        {content && (
                          <small className="tag">
                            {entries.get(a.path)?.group}
                          </small>
                        )}
                        <div className="caption">
                          <span>
                            {content
                              ? nameOf(a.path).replace(/\.[^.]+$/, "")
                              : nameOf(a.path)}
                          </span>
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
        {current &&
          page !== "Overview" &&
          page !== "Playtests" &&
          page !== "GDScript" &&
          page !== "Gameplay analysis" &&
          page !== "Unity Editor" &&
          page !== "Project graph" &&
          page !== "Design map" &&
          page !== "Team" &&
          page !== "Production" &&
          page !== "Asset lab" &&
          page !== "Blueprints" &&
          page !== "Design document" &&
          page !== "Project health" &&
          page !== "Development history" &&
          page !== "World explorer" &&
          page !== "Scan report" && (
            <aside key={current.path}>
              <h3>
                <PanelRight />
                Inspector
              </h3>
              <Preview a={entries.get(current.path)?.image ?? current} />
              <h2>{nameOf(current.path)}</h2>
              <p>{current.path}</p>
              <button
                className="feedbackLink"
                onClick={() => {
                  P(current.path);
                  V("Team");
                }}
              >
                Asset feedback
              </button>
              <Organize store={organization} id={ids.get(current.path)!} />
              {unity && folder.root && (
                <AssetSelection root={folder.root} path={current.path} />
              )}
              <button
                className="outline"
                onClick={() => {
                  setImpactPath(current.path);
                  V("Project graph");
                }}
              >
                <Waypoints />
                Analyze impact
              </button>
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
              {content && (
                <div className="evidence">
                  <b>{entries.get(current.path)?.group}</b>
                  <p>{entries.get(current.path)?.reason}</p>
                  {entries.get(current.path)?.image && (
                    <small>Preview from linked sprite</small>
                  )}
                </div>
              )}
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
                      <summary>
                        GDScript ({current.declarations.length})
                      </summary>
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
              {(page === "Library" || content) && (
                <button
                  className="outline"
                  onClick={() => {
                    P(current.path);
                    V("Dependencies");
                  }}
                >
                  <Network />
                  View dependencies
                </button>
              )}
            </aside>
          )}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
