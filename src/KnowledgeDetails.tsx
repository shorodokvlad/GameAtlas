import type { Asset } from "./indexer.ts";
import type { Condition, Entity, Evidence } from "./knowledge/schema.ts";

export function EvidenceList({
  sources,
  assets,
  open,
}: {
  sources: Evidence[];
  assets?: Map<string, Asset>;
  open: (path: string) => void;
}) {
  return (
    <>
      {sources.map((s, i) => {
        const path =
          s.file +
          (s.line ? ":" + s.line : "") +
          (s.pointer !== undefined ? "#" + s.pointer : "");
        return (
          <div className="kbSource" key={i}>
            <b>{s.confidence}</b>
            {assets?.has(s.file) ? (
              <button onClick={() => open(s.file)}>{path}</button>
            ) : (
              <span>{path}</span>
            )}
            {s.confidence === "inferred" && <p>{s.reason}</p>}
          </div>
        );
      })}
    </>
  );
}

export function ConditionTree({
  rule,
  entities,
  onSelect,
}: {
  rule: Condition;
  entities: Map<string, Entity>;
  onSelect: (id: string) => void;
}) {
  if ("entity" in rule) {
    return (
      <div>
        <button onClick={() => onSelect(rule.entity)}>
          {entities.get(rule.entity)?.name ?? rule.entity}
        </button>{" "}
        {rule.property} {rule.operator} {JSON.stringify(rule.value)}
      </div>
    );
  }
  const [label, children] =
    "all" in rule
      ? (["All", rule.all] as const)
      : "any" in rule
        ? (["Any", rule.any] as const)
        : (["Not", [rule.not]] as const);
  return (
    <div className="kbGroup">
      <b>{label}</b>
      {children.map((child, i) => (
        <div key={i}>
          <ConditionTree rule={child} entities={entities} onSelect={onSelect} />
        </div>
      ))}
    </div>
  );
}
