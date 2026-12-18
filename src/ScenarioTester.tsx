import { useEffect, useMemo, useState } from "react";
import { RotateCcw, ShieldAlert, SlidersHorizontal } from "lucide-react";
import type { Asset } from "./indexer.ts";
import { EvidenceList } from "./KnowledgeDetails.tsx";
import { comparisons } from "./knowledge/connections.ts";
import {
  baselineInputs,
  compareScenarios,
  inputKey,
  type EvaluatedCondition,
  type EvalStatus,
  type ScenarioInputs,
} from "./knowledge/scenario.ts";
import type { Entity, GameKnowledge, Property } from "./knowledge/schema.ts";

function statusLabel(status: EvalStatus | "unconditional") {
  switch (status) {
    case "satisfied":
      return "Satisfied";
    case "unmet":
      return "Unmet";
    case "unknown":
      return "Unknown";
    case "unconditional":
      return "Unconditional";
  }
}

function EvaluatedTree({
  node,
  onSelect,
  assets,
  open,
}: {
  node: EvaluatedCondition;
  onSelect: (id: string) => void;
  assets?: Map<string, Asset>;
  open: (path: string) => void;
}) {
  if (node.kind === "comparison") {
    return (
      <div className={`kbEvalLeaf status-${node.status}`}>
        <div className="kbEvalRow">
          <span>
            <button type="button" onClick={() => onSelect(node.entityId)}>
              {node.entityName}
            </button>{" "}
            {node.property} {node.operator} {JSON.stringify(node.expected)}
          </span>
          <b className={`kbStatusBadge status-${node.status}`}>
            {statusLabel(node.status)}
          </b>
        </div>
        <small>
          Actual:{" "}
          {node.source === "missing"
            ? "missing input"
            : `${JSON.stringify(node.actual)} (${node.source})`}
          {" / "}
          {node.reason}
        </small>
        <EvidenceList sources={node.evidence} assets={assets} open={open} />
      </div>
    );
  }
  const groupTitle =
    node.kind === "all" ? "All" : node.kind === "any" ? "Any" : "Not";
  return (
    <div className={`kbGroup kbEvalGroup status-${node.status}`}>
      <div className="kbEvalRow">
        <b>{groupTitle}</b>
        <b className={`kbStatusBadge status-${node.status}`}>
          {statusLabel(node.status)}
        </b>
      </div>
      <small>{node.reason}</small>
      {node.children.map((child) => (
        <EvaluatedTree
          key={child.path}
          node={child}
          onSelect={onSelect}
          assets={assets}
          open={open}
        />
      ))}
    </div>
  );
}

interface EditableProperty {
  entity: Entity;
  property: Property;
  referenced: boolean;
}

function collectEditableProperties(data: GameKnowledge): EditableProperty[] {
  const referenced = new Set<string>();
  for (const entity of data.entities) {
    if (!entity.when) continue;
    for (const { comparison } of comparisons(entity.when)) {
      referenced.add(inputKey(comparison.entity, comparison.property));
    }
  }
  for (const rel of data.relationships) {
    if (!rel.when) continue;
    for (const { comparison } of comparisons(rel.when)) {
      referenced.add(inputKey(comparison.entity, comparison.property));
    }
  }
  const rows: EditableProperty[] = [];
  for (const entity of data.entities) {
    for (const property of entity.properties ?? []) {
      rows.push({
        entity,
        property,
        referenced: referenced.has(inputKey(entity.id, property.name)),
      });
    }
  }
  rows.sort((a, b) => Number(b.referenced) - Number(a.referenced));
  return rows;
}

function ScenarioInputCell({
  scenarioLabel,
  entity,
  property,
  inputs,
  onChange,
}: {
  scenarioLabel: string;
  entity: Entity;
  property: Property;
  inputs: ScenarioInputs;
  onChange: (next: ScenarioInputs) => void;
}) {
  const key = inputKey(entity.id, property.name);
  const current = Object.hasOwn(inputs, key) ? inputs[key] : property.value;
  const isMissing = current === null || current === undefined;

  function setValue(val: string | number | boolean | null) {
    onChange({ ...inputs, [key]: val });
  }

  return (
    <div className="kbInputCell">
      {typeof property.value === "boolean" ? (
        <select
          aria-label={`${scenarioLabel} ${entity.name} ${property.name}`}
          value={isMissing ? "__missing__" : String(current)}
          onChange={(e) => {
            if (e.target.value === "__missing__") setValue(null);
            else setValue(e.target.value === "true");
          }}
        >
          <option value="true">true</option>
          <option value="false">false</option>
          <option value="__missing__">Missing</option>
        </select>
      ) : typeof property.value === "number" ? (
        <div className="kbInputInline">
          <input
            type="number"
            aria-label={`${scenarioLabel} ${entity.name} ${property.name}`}
            value={isMissing ? "" : String(current)}
            disabled={isMissing}
            placeholder="missing"
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") {
                setValue(null);
                return;
              }
              const parsed = Number(raw);
              setValue(Number.isFinite(parsed) ? parsed : null);
            }}
          />
          <button
            type="button"
            aria-pressed={isMissing}
            aria-label={`${scenarioLabel} ${entity.name} ${property.name} missing`}
            onClick={() => setValue(isMissing ? property.value : null)}
          >
            Missing
          </button>
        </div>
      ) : (
        <div className="kbInputInline">
          <input
            type="text"
            aria-label={`${scenarioLabel} ${entity.name} ${property.name}`}
            value={isMissing ? "" : String(current)}
            disabled={isMissing}
            placeholder="missing"
            onChange={(e) => setValue(e.target.value)}
          />
          <button
            type="button"
            aria-pressed={isMissing}
            aria-label={`${scenarioLabel} ${entity.name} ${property.name} missing`}
            onClick={() => setValue(isMissing ? property.value : null)}
          >
            Missing
          </button>
        </div>
      )}
    </div>
  );
}

export function ScenarioTester({
  data,
  selectedId,
  onSelect,
  assets,
  open,
}: {
  data: GameKnowledge;
  selectedId: string;
  onSelect: (id: string) => void;
  assets?: Map<string, Asset>;
  open: (path: string) => void;
}) {
  const [scenarioA, setScenarioA] = useState<ScenarioInputs>(() =>
    baselineInputs(data),
  );
  const [scenarioB, setScenarioB] = useState<ScenarioInputs>(() =>
    baselineInputs(data),
  );

  useEffect(() => {
    const base = baselineInputs(data);
    setScenarioA(base);
    setScenarioB(base);
  }, [data]);

  const editable = useMemo(() => collectEditableProperties(data), [data]);
  const targetId = useMemo(() => {
    if (selectedId && data.entities.some((e) => e.id === selectedId)) {
      return selectedId;
    }
    const withRule = data.entities.find(
      (e) =>
        e.when ||
        data.relationships.some((r) => r.to === e.id && r.when !== undefined),
    );
    return withRule?.id ?? data.entities[0]?.id ?? "";
  }, [data, selectedId]);

  const comparison = useMemo(() => {
    if (!targetId) return undefined;
    return compareScenarios(data, targetId, scenarioA, scenarioB);
  }, [data, targetId, scenarioA, scenarioB]);

  function resetAll() {
    const base = baselineInputs(data);
    setScenarioA(base);
    setScenarioB(base);
  }

  if (!comparison) {
    return <p>No entities available for scenario testing.</p>;
  }

  return (
    <div className="kbScenarioView">
      <div className="kbGraphControls">
        <label className="kbControl">
          <span>Target</span>
          <select
            aria-label="Scenario target entity"
            value={targetId}
            onChange={(e) => onSelect(e.target.value)}
          >
            {data.entities.map((entity) => {
              const hasRules =
                Boolean(entity.when) ||
                data.relationships.some(
                  (r) => r.to === entity.id && r.when !== undefined,
                );
              return (
                <option key={entity.id} value={entity.id}>
                  {entity.name}
                  {hasRules ? " (has rules)" : ""}
                </option>
              );
            })}
          </select>
        </label>
        <p className="kbScenarioBanner">
          <SlidersHorizontal size={15} />
          Temporary inputs only. Published knowledge is never modified.
        </p>
        <div className="kbGraphButtons">
          <button type="button" onClick={resetAll}>
            <RotateCcw size={15} />
            Reset scenarios
          </button>
        </div>
      </div>

      <section
        className="kbScenarioInputs"
        aria-label="Temporary property inputs"
      >
        <h3>Scenario property values</h3>
        {editable.length ? (
          <div className="kbInputGrid">
            <div className="kbInputHeader">
              <span>Entity and property</span>
              <span>Scenario A</span>
              <span>Scenario B</span>
            </div>
            {editable.map(({ entity, property, referenced }) => (
              <div
                className="kbInputRow"
                key={inputKey(entity.id, property.name)}
              >
                <div>
                  <button type="button" onClick={() => onSelect(entity.id)}>
                    {entity.name}
                  </button>
                  <small>
                    {property.name} (baseline: {JSON.stringify(property.value)}
                    {property.unit ? " " + property.unit : ""})
                    {referenced ? " / rule input" : ""}
                  </small>
                </div>
                <ScenarioInputCell
                  scenarioLabel="Scenario A"
                  entity={entity}
                  property={property}
                  inputs={scenarioA}
                  onChange={setScenarioA}
                />
                <ScenarioInputCell
                  scenarioLabel="Scenario B"
                  entity={entity}
                  property={property}
                  inputs={scenarioB}
                  onChange={setScenarioB}
                />
              </div>
            ))}
          </div>
        ) : (
          <p>No properties are declared in this knowledge document.</p>
        )}
      </section>

      <section
        className="kbScenarioDiff"
        aria-label="Scenario comparison summary"
      >
        <h3>
          Rule outcome changes (Scenario A to Scenario B)
          <span>{comparison.projectChanges.length}</span>
        </h3>
        {comparison.projectChanges.length ? (
          <div className="kbDiffList">
            {comparison.projectChanges.map((item) => (
              <div
                className="kbDiffRow"
                key={`${item.ownerKind}:${item.ownerId}`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item.targetEntityId)}
                >
                  {item.ownerLabel}
                </button>
                <div>
                  <b className={`kbStatusBadge status-${item.before}`}>
                    {statusLabel(item.before)}
                  </b>
                  {" -> "}
                  <b className={`kbStatusBadge status-${item.after}`}>
                    {statusLabel(item.after)}
                  </b>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p>
            No rule status changes between Scenario A and Scenario B. Adjust a
            property value above to compare outcomes.
          </p>
        )}
      </section>

      <div className="kbScenarioCompare">
        {(
          [
            ["Scenario A", comparison.baseline],
            ["Scenario B", comparison.candidate],
          ] as const
        ).map(([title, report]) => (
          <article
            key={title}
            className="kbDetail kbScenarioCard"
            aria-label={`${title} evaluation`}
          >
            <small>
              {title} / {report.systemName} / {report.entity.type}
            </small>
            <h2>{report.entity.name}</h2>

            <h3>
              Eligibility and rule evaluation <span>{report.rules.length}</span>
            </h3>
            {report.rules.length ? (
              report.rules.map((rule) => (
                <div
                  className="kbRuleCard"
                  key={`${rule.ownerKind}:${rule.ownerId}`}
                >
                  <div className="kbEvalRow">
                    <strong>{rule.ownerLabel}</strong>
                    <b className={`kbStatusBadge status-${rule.status}`}>
                      {statusLabel(rule.status)}
                    </b>
                  </div>
                  <small>
                    {rule.confidence} / {rule.summary}
                  </small>
                  {rule.condition ? (
                    <EvaluatedTree
                      node={rule.condition}
                      onSelect={onSelect}
                      assets={assets}
                      open={open}
                    />
                  ) : (
                    <EvidenceList
                      sources={rule.evidence}
                      assets={assets}
                      open={open}
                    />
                  )}
                </div>
              ))
            ) : (
              <p>No conditions or incoming rules recorded for this entity.</p>
            )}

            {(report.missingInputs.length > 0 ||
              report.unsupportedRules.length > 0) && (
              <div className="kbRuleDiagnostics" role="status">
                <strong>
                  <ShieldAlert size={14} /> Missing inputs and unsupported rules
                </strong>
                {report.missingInputs.map((m) => (
                  <p key={inputKey(m.entityId, m.property)}>
                    Missing input: {m.entityName}.{m.property}
                  </p>
                ))}
                {report.unsupportedRules.map((u) => (
                  <p key={u.path}>
                    Unsupported rule ({u.path}): {u.reason}
                  </p>
                ))}
              </div>
            )}

            <h3>
              Documented properties and costs{" "}
              <span>{report.documentedProperties.length}</span>
            </h3>
            {report.documentedProperties.map((fact) => (
              <div key={`${fact.ownerLabel}:${fact.property.name}`}>
                <div className="kbPair">
                  <span>
                    {fact.ownerLabel} / {fact.property.name}
                  </span>
                  <strong>
                    {String(fact.property.value)} {fact.property.unit}
                  </strong>
                </div>
                <EvidenceList
                  sources={fact.evidence}
                  assets={assets}
                  open={open}
                />
              </div>
            ))}
            <p>{report.affordabilityNote}</p>

            <h3>Acquisition and ownership</h3>
            <p>{report.acquisitionNote}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
