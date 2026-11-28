import React, { useState, useEffect, useRef, useMemo } from "react";
import type { VisualRow, VisualTest } from "../../../engine/predicates";
import {
  predicateToVisualModel,
  serializeVisualModel,
  validatePredicate,
} from "../../../engine/predicates";
import type { TabContextHookResult } from "../../../hooks/useTabContext";
import { VisualConditionRow } from "./VisualConditionRow";
import { FormulaEditor } from "./FormulaEditor";
import { ConditionResultLine } from "./ConditionResultLine";

export interface ConditionWorkbenchProps {
  predicate: string;
  isActive?: boolean;
  declaredVariables: readonly string[];
  tabContext?: TabContextHookResult;
  onChange: (predicate: string) => void;
  onConditionErrorChange?: (error: string | null) => void;
}

function getRowError(row: VisualRow, declared: readonly string[]): string | null {
  if (!declared.includes(row.variable)) {
    return `$${row.variable} is not declared. Choose another variable.`;
  }
  if (
    row.test === "is" ||
    row.test === "is not" ||
    row.test === "contains" ||
    row.test === "does not contain"
  ) {
    if (row.value === undefined || row.value === "") {
      return 'Type a value, or use "is empty".';
    }
  }
  if (row.test === "is one of" || row.test === "is not one of") {
    if (!row.values || row.values.length < 2) {
      return 'Add a second value, or use "is".';
    }
  }
  return null;
}

export const ConditionWorkbench: React.FC<ConditionWorkbenchProps> = ({
  predicate,
  isActive = true,
  declaredVariables,
  tabContext,
  onChange,
  onConditionErrorChange,
}) => {
  const [mode, setMode] = useState<"always" | "only-when">(() =>
    predicate.trim() !== "" ? "only-when" : "always"
  );
  const [stashedPredicate, setStashedPredicate] = useState<string>(predicate);

  // Tab state
  const initialModel = predicateToVisualModel(predicate);
  const [activeTab, setActiveTab] = useState<"visual" | "formula">(() => {
    if (predicate.trim() !== "" && initialModel === null) return "formula";
    return "visual";
  });

  // Visual model rows & join state
  const [visualJoin, setVisualJoin] = useState<"and" | "or" | "xor">(() => initialModel?.join ?? "and");
  const [visualRows, setVisualRows] = useState<VisualRow[]>(() => {
    if (initialModel) return initialModel.rows;
    if (predicate.trim() === "" && mode === "only-when") {
      const firstVar = declaredVariables[0] ?? "";
      return [{ variable: firstVar, test: "is", value: "" }];
    }
    return [];
  });

  const nextFocusRef = useRef<HTMLInputElement | null>(null);
  const shouldFocusNewRow = useRef(false);
  const hasVisualEdited = useRef(false);

  // Check visual availability
  const declaredSet = useMemo(() => new Set(declaredVariables), [declaredVariables]);
  const currentVisualModel = predicateToVisualModel(predicate);
  const syntaxProblem = validatePredicate(predicate, declaredSet);
  const isVisualAvailable = currentVisualModel !== null || predicate.trim() === "";
  const visualUnavailableReason = syntaxProblem
    ? "Fix the formula to use the visual editor."
    : "This condition uses grouping that the visual editor cannot show. Edit it as a formula.";

  // Calculate row errors for visual rows
  const rowErrors = visualRows.map((r) => getRowError(r, declaredVariables));
  const firstRowError = rowErrors.find((err): err is string => err !== null) ?? null;

  // Keep parent informed of row errors or formula errors blocking save
  useEffect(() => {
    if (mode === "always") {
      onConditionErrorChange?.(null);
    } else if (activeTab === "visual") {
      onConditionErrorChange?.(firstRowError);
    } else {
      onConditionErrorChange?.(syntaxProblem?.message ?? null);
    }
  }, [mode, activeTab, firstRowError, syntaxProblem, onConditionErrorChange]);

  // Focus value input of newly added row
  useEffect(() => {
    if (shouldFocusNewRow.current && nextFocusRef.current) {
      nextFocusRef.current.focus();
      shouldFocusNewRow.current = false;
    }
  }, [visualRows.length]);

  // Switch to Always
  const handleSelectAlways = () => {
    setMode("always");
    setStashedPredicate(predicate);
    onChange("");
  };

  // Switch to Only when…
  const handleSelectOnlyWhen = () => {
    setMode("only-when");
    if (stashedPredicate.trim() !== "") {
      onChange(stashedPredicate);
      const parsed = predicateToVisualModel(stashedPredicate);
      if (parsed) {
        setVisualJoin(parsed.join);
        setVisualRows(parsed.rows);
        setActiveTab("visual");
      } else {
        setActiveTab("formula");
      }
    } else {
      const firstVar = declaredVariables[0] ?? "";
      const newRows: VisualRow[] =
        declaredVariables.length > 0 ? [{ variable: firstVar, test: "is", value: "" }] : [];
      setVisualJoin("and");
      setVisualRows(newRows);
      setActiveTab("visual");
      // Initial empty row is not written to predicate yet per rule 3
      onChange("");
    }
  };

  // Switch Tab to Visual
  const handleSwitchToVisual = () => {
    if (!isVisualAvailable) return;
    const parsed = predicateToVisualModel(predicate);
    if (parsed) {
      setVisualJoin(parsed.join);
      setVisualRows(parsed.rows);
    } else if (predicate.trim() === "") {
      setVisualRows([]);
    }
    hasVisualEdited.current = false;
    setActiveTab("visual");
  };

  // Switch Tab to Formula
  const handleSwitchToFormula = () => {
    const validRows = visualRows.filter((_, idx) => !rowErrors[idx]);
    setVisualRows(validRows);
    if (hasVisualEdited.current) {
      // Remove rows that have row errors (rule 3)
      if (validRows.length > 0) {
        const text = serializeVisualModel({ join: visualJoin, rows: validRows });
        onChange(text);
      } else {
        onChange("");
      }
    } else if (validRows.length !== visualRows.length && predicate.trim() === "") {
      onChange("");
    }
    setActiveTab("formula");
  };

  // Sync visual row changes
  const updateVisualRows = (newRows: VisualRow[], newJoin = visualJoin) => {
    hasVisualEdited.current = true;
    setVisualRows(newRows);
    setVisualJoin(newJoin);

    const newErrors = newRows.map((r) => getRowError(r, declaredVariables));
    const validRows = newRows.filter((_, idx) => !newErrors[idx]);

    if (validRows.length > 0 && newErrors.every((e) => e === null)) {
      const canonical = serializeVisualModel({ join: newJoin, rows: validRows });
      onChange(canonical);
    } else if (validRows.length > 0) {
      const canonical = serializeVisualModel({ join: newJoin, rows: validRows });
      onChange(canonical);
    } else {
      onChange("");
    }
  };

  const handleRowChange = (index: number, updated: VisualRow) => {
    const next = [...visualRows];
    next[index] = updated;
    updateVisualRows(next);
  };

  /** Sets new rows. `xor` is only for exactly 2 rows (rule 4), so other counts reset it to `and`. */
  const setRowsKeepingJoinValid = (next: VisualRow[]) => {
    const nextJoin = next.length !== 2 && visualJoin === "xor" ? "and" : visualJoin;
    updateVisualRows(next, nextJoin);
  };

  const handleRowRemove = (index: number) => {
    setRowsKeepingJoinValid(visualRows.filter((_, i) => i !== index));
  };

  const handleAddCondition = () => {
    const firstVar = declaredVariables[0] ?? "";
    const newRow: VisualRow = { variable: firstVar, test: "is", value: "" };
    shouldFocusNewRow.current = true;
    setRowsKeepingJoinValid([...visualRows, newRow]);
  };

  const handleJoinChange = (join: "and" | "or" | "xor") => {
    updateVisualRows(visualRows, join);
  };

  const handleSuggestionClick = (name: string, sugTest: VisualTest, sugVal?: string) => {
    const newRow: VisualRow = {
      variable: name,
      test: sugTest,
      value: sugVal,
    };
    // If the only row is a new row with an empty value, replace it (rule 7)
    if (
      visualRows.length === 1 &&
      visualRows[0].test === "is" &&
      (!visualRows[0].value || visualRows[0].value === "")
    ) {
      setRowsKeepingJoinValid([newRow]);
    } else {
      setRowsKeepingJoinValid([...visualRows, newRow]);
    }
  };

  // Suggestions for declared variables when Tab Context is ready
  const isTabReady = tabContext?.state === "ready";
  const suggestions = isTabReady
    ? declaredVariables.slice(0, 4).map((name) => {
        const val = tabContext.variablesMap[name];
        if (val === undefined) {
          return { name, label: `$${name} is missing`, test: "is missing" as VisualTest, value: undefined };
        }
        if (val === "") {
          return { name, label: `$${name} is empty`, test: "is empty" as VisualTest, value: undefined };
        }
        return { name, label: `$${name} is "${val}"`, test: "is" as VisualTest, value: val };
      })
    : [];

  return (
    <div
      className="condition-workbench"
      data-testid="section-action-condition"
    >
      <div className="section-header">
        <h3 className="workbench-title">Show this action</h3>
      </div>

      {/* Mode Switch: Always vs Only when… (Segmented Control matching Wireframe) */}
      <div className="condition-mode-switch">
        <label className={`condition-mode-btn${mode === "always" ? " active" : ""}`}>
          <input
            type="radio"
            name="condition-mode"
            data-testid="btn-condition-always"
            checked={mode === "always"}
            onChange={handleSelectAlways}
          />
          Always
        </label>
        <label className={`condition-mode-btn${mode === "only-when" ? " active" : ""}`}>
          <input
            type="radio"
            name="condition-mode"
            data-testid="btn-condition-only-when"
            checked={mode === "only-when"}
            onChange={handleSelectOnlyWhen}
          />
          Only when…
        </label>
      </div>

      {/* Only when… editor */}
      {mode === "only-when" && (
        <div className="condition-editor-body">
          {/* Mode Tabs: Visual vs Formula */}
          <div className="condition-tabs">
            <div className="condition-tab-buttons">
              <button
                type="button"
                data-testid="tab-condition-visual"
                disabled={!isVisualAvailable}
                className={`condition-tab-btn${activeTab === "visual" ? " active" : ""}`}
                onClick={handleSwitchToVisual}
              >
                Visual
              </button>
              <button
                type="button"
                data-testid="tab-condition-formula"
                className={`condition-tab-btn${activeTab === "formula" ? " active" : ""}`}
                onClick={handleSwitchToFormula}
              >
                Formula
              </button>
            </div>
          </div>

          {/* Visual tab unavailable notice */}
          {!isVisualAvailable && (
            <div
              className="notice-visual-unavailable"
              data-testid="notice-condition-visual-unavailable"
            >
              {visualUnavailableReason}
            </div>
          )}

          {/* Visual Mode Body */}
          {activeTab === "visual" && (
            declaredVariables.length === 0 ? (
              <div
                className="condition-no-variables-alert"
                data-testid="condition-no-variables"
              >
                A condition tests a variable. Add an extraction first.
              </div>
            ) : (
              <div className="visual-mode-body">
                {/* Join selector */}
                {visualRows.length > 1 && (
                  <div className="join-selector-row">
                    <span>Join with:</span>
                    <select
                      className="form-select"
                      data-testid="select-condition-join"
                      aria-label="Condition join operator"
                      value={visualJoin}
                      onChange={(e) => handleJoinChange(e.target.value as "and" | "or" | "xor")}
                    >
                      <option value="and">all of these are true</option>
                      <option value="or">any of these is true</option>
                      {visualRows.length === 2 && (
                        <option value="xor">only one of these is true</option>
                      )}
                    </select>
                  </div>
                )}

                {/* Rows */}
                <div className="visual-rows-list">
                  {visualRows.map((row, idx) => (
                    <VisualConditionRow
                      key={idx}
                      index={idx}
                      row={row}
                      declaredVariables={declaredVariables}
                      tabVariablesMap={tabContext?.variablesMap}
                      tabContextReady={tabContext?.state === "ready"}
                      error={rowErrors[idx]}
                      onChange={(updated) => handleRowChange(idx, updated)}
                      onRemove={() => handleRowRemove(idx)}
                      valueInputRef={idx === visualRows.length - 1 ? nextFocusRef : undefined}
                    />
                  ))}
                </div>

                {/* Add condition button */}
                <div style={{ margin: '8px 0' }}>
                  <button
                    type="button"
                    className="btn-add-condition"
                    data-testid="btn-add-condition"
                    onClick={handleAddCondition}
                  >
                    + Add condition
                  </button>
                </div>

                {/* Values are case-sensitive notice */}
                <div className="condition-case-note">
                  Values are case-sensitive.
                </div>

                {/* Suggestions: Match pages like this one */}
                {suggestions.length > 0 && (
                  <div className="condition-suggestions">
                    <div className="condition-suggestions-title">
                      Match pages like this one:
                    </div>
                    <div className="condition-suggestions-list">
                      {suggestions.map((sug) => (
                        <button
                          key={sug.name}
                          type="button"
                          data-testid={`condition-suggestion-${sug.name}`}
                          className="condition-suggestion-pill"
                          onClick={() => handleSuggestionClick(sug.name, sug.test, sug.value)}
                        >
                          {sug.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* Formula Mode Body */}
          {activeTab === "formula" && (
            <FormulaEditor
              value={predicate}
              onChange={onChange}
              declaredVariables={declaredVariables}
              tabVariablesMap={tabContext?.variablesMap}
              problem={syntaxProblem}
            />
          )}
        </div>
      )}

      {/* Result Line and Test Values */}
      <ConditionResultLine
        predicate={predicate}
        isAlways={mode === "always"}
        isActive={isActive}
        declaredVariables={declaredVariables}
        tabContextState={tabContext?.state ?? "unavailable"}
        tabVariables={tabContext?.variables ?? []}
        tabVariablesMap={tabContext?.variablesMap ?? {}}
        rowError={mode === "only-when" && activeTab === "visual" ? firstRowError : null}
        syntaxProblem={mode === "only-when" ? syntaxProblem : null}
        onRefreshTabContext={tabContext?.refresh ?? (() => {})}
      />
    </div>
  );
};
