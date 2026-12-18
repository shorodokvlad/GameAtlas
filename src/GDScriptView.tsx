import "./gdscript.css";
import { useState } from "react";
import type { Asset } from "./indexer.ts";
export function GDScriptView({
  assets,
  open,
}: {
  assets: Map<string, Asset>;
  open: (p: string) => void;
}) {
  const [query, Q] = useState(""),
    [kind, K] = useState(""),
    [limit, L] = useState(60);
  const scripts = [...assets.values()].filter((a) => a.declarations);
  const rows = scripts
    .flatMap((a) => a.declarations!.map((d) => ({ ...d, path: a.path })))
    .filter(
      (d) =>
        (!kind || kind === d.kind) &&
        (d.name + " " + d.path)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  return (
    <div className="gameplay gdscript">
      <div className="gameActions">
        <input
          aria-label="Search GDScript"
          type="search"
          placeholder="Symbol or file"
          value={query}
          onChange={(e) => {
            Q(e.target.value);
            L(60);
          }}
        />
        <select
          aria-label="Declaration type"
          value={kind}
          onChange={(e) => {
            K(e.target.value);
            L(60);
          }}
        >
          <option value="">All declarations</option>
          {["class_name", "extends", "func", "signal", "export", "const"].map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
      </div>
      <p>
        {scripts.length} scripts / {rows.length} matching declarations
      </p>
      <p>
        Open a declaration to inspect its file and literal resource links.
        Dynamic paths and runtime calls may be missing.
      </p>
      {rows.slice(0, limit).map((d) => (
        <div className="signal" key={d.path + "#" + d.line}>
          <strong>
            <span>{d.kind}</span> {d.name}
          </strong>
          <button className="origin" onClick={() => open(d.path)}>
            {d.path} / line {d.line}
          </button>
        </div>
      ))}
      {rows.length > limit && (
        <button onClick={() => L(limit + 60)}>Show more</button>
      )}
    </div>
  );
}
