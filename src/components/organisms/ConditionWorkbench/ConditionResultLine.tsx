import React, { useState } from "react";
import type { TabContextState, TabContextVariable } from "../../../engine/tab-context";
import {
  evaluatePredicateAst,
  explainPredicate,
  parsePredicate,
  type PredicateProblem,
  type Variables,
} from "../../../engine/predicates";

export type TestValueState = "From tab" | "Text" | "Empty" | "Missing";

export interface TestValueRowState {
  state: TestValueState;
  text: string;
}

export interface ConditionResultLineProps {
  predicate: string;
  isAlways: boolean;
  isActive: boolean;
  declaredVariables: readonly string[];
  tabContextState: TabContextState;
  tabVariables: TabContextVariable[];
  tabVariablesMap: Record<string, string | undefined>;
  rowError?: string | null;
  syntaxProblem?: PredicateProblem | null;
  onRefreshTabContext: () => void;
}

export const ConditionResultLine: React.FC<ConditionResultLineProps> = ({
  predicate,
  isAlways,
  isActive,
  declaredVariables,
  tabContextState,
  tabVariables,
  tabVariablesMap,
  rowError,
  syntaxProblem,
  onRefreshTabContext,
}) => {
  const [isTestValuesOpen, setIsTestValuesOpen] = useState(false);
  const [testValues, setTestValues] = useState<Record<string, TestValueRowState>>({});

  // Reset test values
  const handleReset = () => {
    setTestValues({});
  };

  const setRowState = (varName: string, state: TestValueState) => {
    setTestValues((prev) => ({
      ...prev,
      [varName]: { state, text: prev[varName]?.text ?? "" },
    }));
  };

  const setRowText = (varName: string, text: string) => {
    setTestValues((prev) => ({
      ...prev,
      [varName]: { state: "Text", text },
    }));
  };

  // Check if any test value is set (state !== "From tab")
  const hasActiveTestValues = Object.values(testValues).some(
    (tv) => tv.state !== "From tab"
  );

  // Compute effective variables by merging test values with tab variables
  const effectiveVars: Variables = {};
  const variableHasValue: Record<string, boolean> = {};

  for (const name of declaredVariables) {
    const testVal = testValues[name];
    if (testVal && testVal.state !== "From tab") {
      variableHasValue[name] = true;
      if (testVal.state === "Text") effectiveVars[name] = testVal.text;
      else if (testVal.state === "Empty") effectiveVars[name] = "";
      else if (testVal.state === "Missing") effectiveVars[name] = undefined;
    } else {
      if (tabContextState === "ready") {
        variableHasValue[name] = true;
        effectiveVars[name] = tabVariablesMap[name];
      } else {
        variableHasValue[name] = false;
        effectiveVars[name] = undefined;
      }
    }
  }

  // Determine result state in exact priority order (specs 06.5 rule 9):
  // 1. disabled
  // 2. always
  // 3. invalid
  // 4. unknown
  // 5. shows / hidden
  let resultState: "always" | "shows" | "hidden" | "invalid" | "disabled" | "unknown" = "always";
  let resultText = "";
  let decidingClauseText = "";

  const cleanPredicate = predicate.trim();

  if (!isActive) {
    resultState = "disabled";
    resultText = "This action is disabled. It does not show on any page.";
  } else if (isAlways || !cleanPredicate) {
    resultState = "always";
    resultText = "No condition. This action shows on every page where the configuration applies.";
  } else if (rowError || syntaxProblem) {
    resultState = "invalid";
    const problemMsg = rowError ?? syntaxProblem?.message ?? "Invalid condition.";
    resultText = `Never shows. ${problemMsg}`;
  } else {
    const parsed = parsePredicate(cleanPredicate);
    if (!parsed.ok) {
      resultState = "invalid";
      resultText = `Never shows. ${parsed.error}`;
    } else {
      // Check if predicate reads any variable without a value
      const readsUnknownVar = parsed.variables.some((v) => !variableHasValue[v]);
      if (readsUnknownVar) {
        resultState = "unknown";
        let tabContextMsg = "Reading this tab…";
        if (tabContextState === "no-match") {
          tabContextMsg = "This configuration does not match this tab.";
        } else if (tabContextState === "unavailable") {
          tabContextMsg = "Labeler cannot read this tab.";
        }
        resultText = `${tabContextMsg} Set test values to try the condition.`;
      } else {
        const explanation = explainPredicate(parsed.ast, effectiveVars);
        decidingClauseText = explanation.decidingClause.formatted;
        if (explanation.result) {
          resultState = "shows";
          resultText = `Shows on this tab. ${decidingClauseText}`;
        } else {
          resultState = "hidden";
          resultText = `Hidden on this tab. ${decidingClauseText}`;
        }
      }
    }
  }

  const prefix = hasActiveTestValues && (resultState === "shows" || resultState === "hidden")
    ? "With test values: "
    : "";

  return (
    <div className="condition-result-section mt-3 pt-2 border-t">
      {/* Live Result Line */}
      <div
        className="condition-result-line flex items-center justify-between gap-2 text-xs py-1"
        data-testid="condition-result"
        data-state={resultState}
        aria-live="polite"
      >
        <span className="font-medium text-gray-800">
          {prefix}{resultText}
        </span>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span
            data-testid="tab-context-status"
            data-state={tabContextState}
            className="text-gray-400 text-xs hidden"
          >
            {tabContextState}
          </span>
          <button
            type="button"
            data-testid="btn-refresh-tab-context"
            aria-label="Refresh tab context"
            title="Refresh tab values"
            className="text-gray-400 hover:text-gray-600 focus:outline-none"
            onClick={onRefreshTabContext}
          >
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Test Values Simulator Section */}
      <details
        className="test-values-wrapper mt-2"
        data-testid="section-test-values"
        open={isTestValuesOpen}
        onToggle={(e) => setIsTestValuesOpen(e.currentTarget.open)}
      >
        <summary className="text-xs text-blue-600 hover:underline cursor-pointer focus:outline-none font-medium">
          Test values
        </summary>

        <div className="section-test-values-body mt-2 bg-gray-50 border rounded p-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-600 border-b pb-1">
            <span>Try condition with test values (does not affect page)</span>
            <button
              type="button"
              data-testid="btn-reset-test-values"
              className="text-xs text-gray-500 hover:text-gray-800 underline focus:outline-none"
              onClick={handleReset}
            >
              Reset
            </button>
          </div>

          {declaredVariables.map((name) => {
            const rowVal = testValues[name] ?? { state: "From tab", text: "" };
            const tabVal = tabContextState === "ready" ? tabVariablesMap[name] : undefined;
            let tabValHint = "no tab value";
            if (tabContextState === "ready") {
              if (tabVal === undefined) tabValHint = "missing";
              else if (tabVal === "") tabValHint = "empty";
              else tabValHint = `"${tabVal}"`;
            }

            return (
              <div
                key={name}
                className="test-value-row flex items-center gap-2 text-xs"
                data-testid={`test-value-row-${name}`}
              >
                <span className="w-24 font-mono truncate" title={`$${name} (${tabValHint})`}>
                  ${name} <span className="text-gray-400 font-sans">({tabValHint})</span>
                </span>

                <select
                  className="form-select text-xs py-0.5 px-2 border rounded"
                  data-testid={`select-test-value-state-${name}`}
                  value={rowVal.state}
                  onChange={(e) => setRowState(name, e.target.value as TestValueState)}
                >
                  <option value="From tab">From tab</option>
                  <option value="Text">Text</option>
                  <option value="Empty">Empty</option>
                  <option value="Missing">Missing</option>
                </select>

                <input
                  type="text"
                  className="form-text-input text-xs py-0.5 px-2 border rounded flex-1 disabled:opacity-40 disabled:bg-gray-100"
                  data-testid={`input-test-value-${name}`}
                  placeholder="Test value"
                  disabled={rowVal.state !== "Text"}
                  value={rowVal.text}
                  onChange={(e) => setRowText(name, e.target.value)}
                />
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
};
