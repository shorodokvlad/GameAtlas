import { useEffect, useMemo, useState } from "react";
import { ZodError } from "zod";
import {
  ArrowRight,
  FileJson,
  GitFork,
  Layers,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import type { Source, Asset } from "./indexer.ts";
import { ConditionTree, EvidenceList } from "./KnowledgeDetails.tsx";
import { ProgressionGraph } from "./ProgressionGraph.tsx";
import { ScenarioTester } from "./ScenarioTester.tsx";
import type {
  GameKnowledge,
  Entity,
  Relationship,
} from "./knowledge/schema.ts";
import { parseKnowledge, maxKnowledgeBytes } from "./knowledge/validate.ts";
import "./systems.css";

type SystemsView = "browse" | "graph" | "scenario";
type Links = { assets?: Map<string, Asset>; open: (path: string) => void };
export function Systems({ source, assets, open }: Links & { source?: Source }) {
  const [snapshot, setSnapshot] = useState<File>();
  const [view, setView] = useState<SystemsView>("browse");
  const input = snapshot ?? source;
  const [result, setResult] = useState<{
    input: File | Source;
    data?: GameKnowledge;
    error?: string;
  }>();
  useEffect(() => {
    if (!input) return;
    let active = true;
    async function load(file: File | Source) {
      try {
        if (file.size > maxKnowledgeBytes)
          throw Error("Knowledge document exceeds 4 MiB");
        const blob = file instanceof File ? file : await file.read();
        const data = parseKnowledge(await blob.text());
        if (active) setResult({ input: file, data });
      } catch (e) {
        const issue = e instanceof ZodError ? e.issues[0] : undefined;
        if (active)
          setResult({
            input: file,
            error: issue
              ? issue.path.join(".") + " " + issue.message
              : String(e).slice(0, 240),
          });
      }
    }
    void load(input);
    return () => {
      active = false;
    };
  }, [input]);
  const current = result?.input === input ? result : undefined;
  return (
    <div className="knowledge">
      <div className="kbBar">
        <div>
          <strong>{current?.data?.project.name ?? "Game knowledge"}</strong>
          <small>
            {snapshot
              ? "Snapshot - " + snapshot.name
              : ".gameatlas/knowledge.json"}
          </small>
        </div>
        {snapshot && (
          <button onClick={() => setSnapshot(undefined)}>
            Return to project
          </button>
        )}
        <label>
          <FileJson size={16} />
          Open knowledge file
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setSnapshot(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {!input ? (
        <p>
          No published knowledge found. Run gameatlas-discover with Codex or
          Claude Code and reopen the project, or open a validated knowledge file
          above.
        </p>
      ) : current?.error ? (
        <p role="alert">Cannot display knowledge. {current.error}</p>
      ) : current?.data ? (
        <Browser
          data={current.data}
          assets={snapshot ? undefined : assets}
          open={open}
          view={view}
          setView={setView}
        />
      ) : (
        <p>Loading knowledge...</p>
      )}
    </div>
  );
}

function catalog(data: GameKnowledge) {
  const systems = new Map(data.systems.map((s) => [s.id, s]));
  const counts = new Map<string, number>();
  const entities = new Map(data.entities.map((e) => [e.id, e]));
  const links = new Map<string, Relationship[]>();
  for (const e of data.entities) {
    counts.set(e.system, (counts.get(e.system) ?? 0) + 1);
    links.set(e.id, []);
  }
  for (const r of data.relationships) {
    links.get(r.from)!.push(r);
    if (r.from !== r.to) links.get(r.to)!.push(r);
  }
  return { systems, counts, entities, links };
}

function Browser({
  data,
  assets,
  open,
  view,
  setView,
}: Links & {
  data: GameKnowledge;
  view: SystemsView;
  setView: (view: SystemsView) => void;
}) {
  const { systems, counts, entities, links } = useMemo(
    () => catalog(data),
    [data],
  );
  const [system, setSystem] = useState(""),
    [query, search] = useState(""),
    [type, setType] = useState(""),
    [selected, select] = useState(""),
    [limit, more] = useState(60);
  const group = systems.get(system);
  const pool = group
    ? data.entities.filter((e) => e.system === group.id)
    : data.entities;
  const types = [...new Set(pool.map((e) => e.type))].sort();
  const term = query.trim().toLowerCase();
  const matches = pool.filter(
    (e) =>
      (!type || type === e.type) &&
      [e.name, e.id, e.type, e.description, systems.get(e.system)?.name].some(
        (v) => v?.toLowerCase().includes(term),
      ),
  );
  const item = matches.find((e) => e.id === selected) ?? matches[0];
  function choose(id = "") {
    setSystem(id);
    search("");
    setType("");
    select("");
    more(60);
  }
  function jump(id: string) {
    const e = entities.get(id)!;
    choose(e.system);
    select(id);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(".kbDetail")?.focus(),
    );
  }
  function facts(f: Entity | Relationship) {
    return (
      <>
        {f.description && <p>{f.description}</p>}
        {f.properties?.map((p) => (
          <div key={p.name}>
            <div className="kbPair">
              <span>{p.name}</span>
              <strong>
                {String(p.value)} {p.unit}
              </strong>
            </div>
            {p.evidence && (
              <EvidenceList sources={p.evidence} assets={assets} open={open} />
            )}
          </div>
        ))}
        {f.when && (
          <div className="kbWhen">
            <strong>Conditions</strong>
            <ConditionTree rule={f.when} entities={entities} onSelect={jump} />
          </div>
        )}
        <EvidenceList sources={f.evidence} assets={assets} open={open} />
      </>
    );
  }
  const related = item ? links.get(item.id)! : [];
  return (
    <>
      <div className="kbMode" role="toolbar" aria-label="Systems view mode">
        <button
          type="button"
          aria-pressed={view === "browse"}
          onClick={() => setView("browse")}
        >
          <Layers size={15} />
          Browse
        </button>
        <button
          type="button"
          aria-pressed={view === "graph"}
          onClick={() => setView("graph")}
        >
          <GitFork size={15} />
          Progression graph
        </button>
        <button
          type="button"
          aria-pressed={view === "scenario"}
          onClick={() => setView("scenario")}
        >
          <SlidersHorizontal size={15} />
          Scenario tester
        </button>
      </div>
      {view === "graph" ? (
        <ProgressionGraph
          data={data}
          selectedId={item?.id ?? ""}
          onSelect={jump}
          assets={assets}
          open={open}
        />
      ) : view === "scenario" ? (
        <ScenarioTester
          data={data}
          selectedId={item?.id ?? ""}
          onSelect={jump}
          assets={assets}
          open={open}
        />
      ) : (
        <div className="kbGrid">
          <section>
            <h3>
              <Layers size={16} />
              Systems <span>{systems.size}</span>
            </h3>
            <button aria-pressed={!group} onClick={() => choose()}>
              All systems<span>{entities.size}</span>
            </button>
            {data.systems.map((s) => (
              <button
                key={s.id}
                title={s.id}
                aria-pressed={s === group}
                onClick={() => choose(s.id)}
              >
                {s.name}
                <span>{counts.get(s.id) ?? 0}</span>
              </button>
            ))}
          </section>
          <section>
            <h3>
              Entities <span>{matches.length}</span>
            </h3>
            {group?.description && <p>{group.description}</p>}
            <label>
              <Search size={16} />
              <input
                aria-label="Search entities"
                placeholder="Search entities"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  select("");
                  more(60);
                }}
              />
            </label>
            <select
              aria-label="Entity type"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                select("");
                more(60);
              }}
            >
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {(item && matches.indexOf(item) >= limit
              ? [item, ...matches.slice(0, limit)]
              : matches.slice(0, limit)
            ).map((e) => (
              <button
                key={e.id}
                aria-pressed={item === e}
                title={e.id}
                onClick={() => select(e.id)}
              >
                <div>
                  {e.name}
                  <small>
                    {e.type} / {systems.get(e.system)!.name}
                  </small>
                </div>
              </button>
            ))}
            {matches.length > limit && (
              <button onClick={() => more(limit + 60)}>Show more</button>
            )}
            {!matches.length && <p>No matching entities</p>}
          </section>
          {item && (
            <article key={item.id} tabIndex={-1} className="kbDetail">
              <div className="kbDetailHead">
                <small>
                  {systems.get(item.system)!.name} / {item.type}
                </small>
                <div className="kbDetailActions">
                  <button type="button" onClick={() => setView("graph")}>
                    <GitFork size={14} /> Open in graph
                  </button>
                  <button type="button" onClick={() => setView("scenario")}>
                    <SlidersHorizontal size={14} /> Test scenarios
                  </button>
                </div>
              </div>
              <h2>{item.name}</h2>
              <code>{item.id}</code>
              {facts(item)}
              <h3>
                Relationships <span>{related.length}</span>
              </h3>
              {related.map((r) => {
                const outgoing = r.from === item.id;
                const other = entities.get(outgoing ? r.to : r.from)!;
                const button = (
                  <button title={other.id} onClick={() => jump(other.id)}>
                    {other.name}
                  </button>
                );
                return (
                  <div className="kbLink" key={r.id}>
                    <small>
                      {outgoing ? "Outgoing" : "Incoming"} /{" "}
                      {systems.get(other.system)!.name}
                    </small>
                    <div>
                      {outgoing ? item.name : button} <ArrowRight size={14} />{" "}
                      {r.type} <ArrowRight size={14} />{" "}
                      {outgoing ? button : item.name}
                    </div>
                    {facts(r)}
                  </div>
                );
              })}
            </article>
          )}
        </div>
      )}
    </>
  );
}
