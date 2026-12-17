import { useEffect, useState } from "react";
import {
  Box,
  FileCode,
  LocateFixed,
  Search,
  TriangleAlert,
} from "lucide-react";
import {
  pollEditor,
  selectEditor,
  type EditorPart,
  type EditorSnapshot,
} from "./desktop.ts";
import "./unity.css";
function issues(part: EditorPart) {
  return part.missing || part.fields.some((f) => f.broken);
}
function Selection({
  root,
  stamp,
  node,
  path,
}: {
  root: string;
  stamp?: string;
  node?: number;
  path?: string;
}) {
  const [busy, B] = useState(false),
    [message, M] = useState("");
  async function send() {
    B(true);
    M("");
    try {
      const key = stamp ?? (await pollEditor(root, "")).key;
      M(await selectEditor(root, key, node, path));
    } catch (e) {
      M(String(e));
    } finally {
      B(false);
    }
  }
  return (
    <>
      <button className="outline" disabled={busy} onClick={send}>
        <LocateFixed />
        {busy ? "Waiting for Unity…" : "Select in Unity"}
      </button>
      {message && <p role="status">{message}</p>}
    </>
  );
}
export function AssetSelection({ root, path }: { root: string; path: string }) {
  return <Selection root={root} path={path} />;
}
function Component({ part }: { part: EditorPart }) {
  const flagged = issues(part);
  return (
    <details
      className={flagged ? "brokenPart" : ""}
      open={flagged || part.type !== "Transform"}
    >
      <summary>
        {part.type}
        {flagged ? " (issue)" : ""}
      </summary>
      {part.fields.map((f) => (
        <div key={f.name} className={f.broken ? "brokenField" : ""}>
          <span>{f.name}</span>
          <b>{f.value}</b>
        </div>
      ))}
      {part.truncated && <p>Some fields are omitted.</p>}
    </details>
  );
}
function Help() {
  return (
    <div className="editorHelp">
      <FileCode />
      <h2>Connect your Unity Editor</h2>
      <p>
        Use the GameAtlas Mac app and Unity 6000.7 or later. Open the same
        project in both apps.
      </p>
      <ol>
        <li>In Unity Package Manager, choose Install package from disk.</li>
        <li>
          Select <code>unity/package.json</code> from the GameAtlas repository.
        </li>
        <li>
          Enable <b>Tools / GameAtlas / Live connection</b> in Unity.
        </li>
      </ol>
      <p>
        While enabled, GameAtlas reads local snapshots of loaded scenes and the
        selected ScriptableObject. Serialized fields may contain private values.
        Turn off the connection in Unity to clear the snapshot.
      </p>
    </div>
  );
}
export function UnityView({ root }: { root?: string }) {
  const [live, set] = useState<{ key: string; data: EditorSnapshot }>();
  const [error, E] = useState(""),
    [query, Q] = useState(""),
    [only, F] = useState(false),
    [selection, S] = useState(-1),
    [script, A] = useState(false);
  useEffect(() => {
    if (!root) return;
    let active = true,
      known = "",
      running = false;
    async function poll() {
      if (running) return;
      running = true;
      try {
        const update = await pollEditor(root!, known);
        if (!active) return;
        if (update.snapshot) {
          const snapshot = update.snapshot;
          if (
            !Array.isArray(snapshot.nodes) ||
            !snapshot.nodes.every(
              (n) =>
                n &&
                typeof n.name === "string" &&
                typeof n.scene === "string" &&
                Array.isArray(n.components) &&
                n.components.every(validPart),
            ) ||
            (snapshot.scriptable?.type && !validPart(snapshot.scriptable))
          )
            throw Error("Unsupported Editor snapshot");
          set({ key: update.key, data: snapshot });
          known = update.key;
        }
        E("");
      } catch (e) {
        if (active) {
          E(String(e));
          set(undefined);
          known = "";
        }
      } finally {
        running = false;
      }
    }
    void poll();
    const timer = setInterval(poll, 1200);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [root]);
  if (!root || !live)
    return (
      <>
        {root && <p role="status">{error || "Checking Unity connection…"}</p>}
        <Help />
      </>
    );
  const { data, key } = live;
  const depths = new Map<number, number>();
  const term = query.trim().toLowerCase();
  const matches = data.nodes.filter((n) => {
    depths.set(
      n.id,
      n.parent === -1 ? 0 : Math.min(12, (depths.get(n.parent) ?? 0) + 1),
    );
    return (
      (!only || n.components.some(issues)) &&
      (!term ||
        [n.name, n.scene, ...n.components.map((c) => c.type)].some((s) =>
          s.toLowerCase().includes(term),
        ))
    );
  });
  const asset =
    data.scriptable?.type && (!only || issues(data.scriptable))
      ? data.scriptable
      : undefined;
  const current = matches.find((n) => n.id === selection) ?? matches[0];
  const showAsset = asset && (script || !current);
  return (
    <div className="editor">
      <div className="editorTop">
        <b>Connected to Unity {data.version}</b>
        <small>
          {data.scenes} loaded {data.scenes === 1 ? "scene" : "scenes"}
        </small>
        <small>
          {data.nodes.length}{" "}
          {data.nodes.length === 1 ? "GameObject" : "GameObjects"}
        </small>
        <button
          aria-pressed={only}
          onClick={() => {
            F(!only);
            A(false);
          }}
        >
          <TriangleAlert />
          Issues ({data.issues})
        </button>
      </div>
      {data.truncated && (
        <p role="alert">
          This snapshot reached an inspection limit. Some objects or fields are
          omitted.
        </p>
      )}
      <div className="editorGrid">
        <div className="hierarchy">
          <div className="search">
            <Search />
            <input
              aria-label="Search hierarchy"
              type="search"
              value={query}
              placeholder="Find objects or components…"
              onChange={(e) => {
                Q(e.target.value);
                A(false);
              }}
            />
          </div>
          {asset && (
            <button aria-pressed={!!showAsset} onClick={() => A(true)}>
              <FileCode />
              <span>{data.selected}</span>
              {issues(asset) && <TriangleAlert />}
            </button>
          )}
          {matches.map((n, i) => (
            <div key={n.id}>
              {(!i || matches[i - 1].scene !== n.scene) && (
                <label>{n.scene || "Untitled scene"}</label>
              )}
              <button
                title={n.name}
                aria-pressed={!showAsset && current === n}
                onClick={() => {
                  S(n.id);
                  A(false);
                }}
                style={{ paddingLeft: 10 + (depths.get(n.id) ?? 0) * 12 }}
              >
                <Box />
                <span>{n.name}</span>
                {!n.active && <small>Inactive</small>}
                {n.components.some(issues) && (
                  <TriangleAlert aria-label="Issue" />
                )}
              </button>
            </div>
          ))}
          {!matches.length && <p>No matching GameObjects.</p>}
        </div>
        <div className="editorDetail">
          {showAsset && asset ? (
            <>
              <h2>{data.selected}</h2>
              <p>Selected ScriptableObject</p>
              <Component part={asset} />
            </>
          ) : current ? (
            <>
              <h2>{current.name}</h2>
              <p>{current.scene}</p>
              <Selection
                key={current.id}
                stamp={key}
                node={current.id}
                root={root}
              />
              <label>Components ({current.components.length})</label>
              {current.components.map((part, i) => (
                <Component key={current.id + "-" + part.type + i} part={part} />
              ))}
            </>
          ) : (
            <p>Select a scene object or a ScriptableObject in Unity.</p>
          )}
        </div>
      </div>
      <p>
        Choose a ScriptableObject in Unity to inspect its fields here. Checks
        cover loaded objects and visible serialized fields only.
      </p>
    </div>
  );
}
function validPart(p: EditorPart) {
  return (
    p &&
    typeof p.type === "string" &&
    Array.isArray(p.fields) &&
    p.fields.every(
      (f) => f && typeof f.name === "string" && typeof f.value === "string",
    )
  );
}
