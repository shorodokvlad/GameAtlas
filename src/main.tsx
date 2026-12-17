import { useEffect, useState, useRef } from "react";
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
  const lock = useRef(false);
  async function load(open = false, auto = false) {
    if (lock.current) return;
    lock.current = true;
    if (!auto) B(true);
    try {
      const target = open ? await choose() : folder;
      const files = await target.files();
      if (!files.length && target !== demo)
        throw Error(
          "Choose a Unity project root containing Assets and ProjectSettings.",
        );
      const next = await scan(files, auto ? index : undefined);
      E("");
      if (
        auto &&
        index &&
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
      F(target);
      I(next);
      if (open) {
        P("");
        filter("All assets");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) E(String(e));
    } finally {
      lock.current = false;
      B(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!folder.live) return;
    const id = setInterval(() => {
      if (!document.hidden) void load(false, true);
    }, 15000);
    return () => clearInterval(id);
  }, [folder, index]);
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
  const warnings = index?.warnings ?? [];
  return (
    <>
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
              <small>Unity {index?.version}</small>
            </div>
            {folder === demo && <em>DEMO</em>}
          </section>
          <label>Workspace</label>
          {["Library", "Dependencies", "Scan report"].map((v, i) => {
            const Icon = [Boxes, Network, ScanLine][i];
            return (
              <button
                key={v}
                className={page === v ? "active" : ""}
                onClick={() => V(v)}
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
              ? "Local · Auto-refresh"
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
              {page === "Library"
                ? shown.length
                : page === "Scan report"
                  ? warnings.length
                  : null}
            </small>
          </h1>
          {page === "Scan report" ? (
            <>
              <p>
                {all.length} assets · {warnings.length} scan warnings
              </p>
              {warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
              <h3>Unresolved references</h3>
              <p>These may point to packages outside Assets.</p>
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
                {page === "Library" && (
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
                <div className="graph">
                  <label>Used by</label>
                  {links(current.usedBy)}
                  <i />
                  <b>{nameOf(current.path)}</b>
                  <i />
                  <label>References</label>
                  {links(current.uses)}
                </div>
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
        {current && page !== "Scan report" && (
          <aside key={current.path}>
            <h3>
              <PanelRight />
              Inspector
            </h3>
            <Preview a={current} />
            <h2>{nameOf(current.path)}</h2>
            <p>{current.path}</p>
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
            <p>
              GUID
              <br />
              {current.guid ?? "Unavailable"}
            </p>
            <hr />
            <label>Used by · {current.usedBy.length}</label>
            {links(current.usedBy)}
            <label>References · {current.uses.length}</label>
            {links(current.uses)}
            {page === "Library" && (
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
