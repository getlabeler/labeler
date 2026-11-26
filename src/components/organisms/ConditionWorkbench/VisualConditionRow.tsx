import React, { useState } from "react";
import type { VisualRow, VisualTest } from "../../../engine/predicates";

export interface VisualConditionRowProps {
  index: number;
  row: VisualRow;
  declaredVariables: readonly string[];
  tabVariablesMap?: Record<string, string | undefined>;
  tabContextReady?: boolean;
  error?: string | null;
  onChange: (row: VisualRow) => void;
  onRemove: () => void;
  valueInputRef?: React.Ref<HTMLInputElement>;
}

export const VisualConditionRow: React.FC<VisualConditionRowProps> = ({
  index,
  row,
  declaredVariables,
  tabVariablesMap,
  tabContextReady,
  error,
  onChange,
  onRemove,
  valueInputRef,
}) => {
  const [newItemText, setNewItemText] = useState("");

  const needsSingleValue =
    row.test === "is" ||
    row.test === "is not" ||
    row.test === "contains" ||
    row.test === "does not contain";

  const isListTest = row.test === "is one of" || row.test === "is not one of";

  const handleTestChange = (newTest: VisualTest) => {
    if (newTest === "is one of" || newTest === "is not one of") {
      const initialValues = row.values && row.values.length > 0
        ? row.values
        : row.value ? [row.value] : [];
      onChange({
        ...row,
        test: newTest,
        value: undefined,
        values: initialValues,
      });
    } else if (
      newTest === "is" ||
      newTest === "is not" ||
      newTest === "contains" ||
      newTest === "does not contain"
    ) {
      onChange({
        ...row,
        test: newTest,
        value: row.value ?? (row.values?.[0] ?? ""),
        values: undefined,
      });
    } else {
      onChange({
        ...row,
        test: newTest,
        value: undefined,
        values: undefined,
      });
    }
  };

  const handleAddListItem = (text: string) => {
    if (!text) return;
    const current = row.values ?? [];
    onChange({
      ...row,
      values: [...current, text],
    });
    setNewItemText("");
  };

  const handleRemoveListItem = (itemIndex: number) => {
    const current = row.values ?? [];
    onChange({
      ...row,
      values: current.filter((_, i) => i !== itemIndex),
    });
  };

  const handleListPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const paste = e.clipboardData.getData("text");
    if (paste.includes("\n") || paste.includes("\r")) {
      e.preventDefault();
      const lines = paste
        .split(/\r?\n/)
        .filter((l) => l.length > 0);
      if (lines.length > 0) {
        const current = row.values ?? [];
        onChange({
          ...row,
          values: [...current, ...lines],
        });
      }
    }
  };

  return (
    <div className="condition-row mb-2" data-testid={`condition-row-${index}`}>
      <div className="flex flex-wrap items-center gap-2">
        {/* Variable Select */}
        <select
          className="form-select text-xs py-1 px-2 border rounded"
          data-testid={`select-condition-variable-${index}`}
          aria-label={`Row ${index + 1} variable`}
          value={row.variable}
          onChange={(e) => onChange({ ...row, variable: e.target.value })}
        >
          {!declaredVariables.includes(row.variable) && row.variable && (
            <option key={row.variable} value={row.variable}>
              ${row.variable} (undeclared)
            </option>
          )}
          {declaredVariables.map((v) => {
            let label = `$${v}`;
            if (tabContextReady && tabVariablesMap) {
              const val = tabVariablesMap[v];
              if (val === undefined) label += " · missing";
              else if (val === "") label += " · empty";
              else label += ` · "${val}"`;
            }
            return (
              <option key={v} value={v}>
                {label}
              </option>
            );
          })}
        </select>

        {/* Test Select */}
        <select
          className="form-select text-xs py-1 px-2 border rounded"
          data-testid={`select-condition-test-${index}`}
          aria-label={`Row ${index + 1} test`}
          value={row.test}
          onChange={(e) => handleTestChange(e.target.value as VisualTest)}
        >
          <option value="is">is</option>
          <option value="is not">is not</option>
          <option value="contains">contains</option>
          <option value="does not contain">does not contain</option>
          <option value="is one of">is one of</option>
          <option value="is not one of">is not one of</option>
          <option value="has a value">has a value</option>
          <option value="is empty">is empty</option>
          <option value="is missing">is missing</option>
          <option value="is present">is present</option>
        </select>

        {/* Single Value Input */}
        {needsSingleValue && (
          <input
            ref={valueInputRef}
            type="text"
            className="form-text-input text-xs py-1 px-2 border rounded flex-1 min-w-[120px]"
            data-testid={`input-condition-value-${index}`}
            aria-label={`Row ${index + 1} value`}
            placeholder="Value"
            value={row.value ?? ""}
            onChange={(e) => onChange({ ...row, value: e.target.value })}
          />
        )}

        {/* Remove Row Button */}
        <button
          type="button"
          className="btn-remove text-gray-400 hover:text-red-500 text-sm px-2 py-0.5 rounded focus:outline-none"
          data-testid={`btn-remove-condition-${index}`}
          aria-label={`Remove condition ${index + 1}`}
          onClick={onRemove}
          title={`Remove condition ${index + 1}`}
        >
          ✕
        </button>
      </div>

      {/* List Values Input for 'is one of' and 'is not one of' */}
      {isListTest && (
        <div className="list-items-container mt-1 pl-4 flex flex-wrap items-center gap-1.5">
          {(row.values ?? []).map((val, j) => (
            <span
              key={j}
              className="list-value-item inline-flex items-center gap-1 bg-gray-100 border text-xs px-2 py-0.5 rounded"
              data-testid={`condition-value-item-${index}-${j}`}
            >
              <span>{val}</span>
              <button
                type="button"
                className="text-gray-400 hover:text-red-600 focus:outline-none"
                data-testid={`btn-remove-condition-value-item-${index}-${j}`}
                aria-label={`Remove item ${j + 1}`}
                onClick={() => handleRemoveListItem(j)}
              >
                ×
              </button>
            </span>
          ))}
          <input
            ref={valueInputRef}
            type="text"
            className="form-text-input text-xs py-0.5 px-2 border rounded w-28"
            placeholder="Type & press Enter"
            data-testid={`input-condition-value-item-${index}`}
            aria-label={`Add value for row ${index + 1}`}
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddListItem(newItemText);
              }
            }}
            onPaste={handleListPaste}
          />
        </div>
      )}

      {/* Help text for existence tests (rule 6) */}
      {(row.test === "has a value" ||
        row.test === "is empty" ||
        row.test === "is missing" ||
        row.test === "is present") && (
        <div className="text-[11px] text-gray-500 mt-0.5 pl-1">
          has a value (set and not empty), is empty (set to empty text), is missing (not set at all).
        </div>
      )}

      {/* Row Error */}
      {error && (
        <div
          className="error-condition-row text-xs text-red-600 mt-1"
          data-testid={`error-condition-row-${index}`}
        >
          {error}
        </div>
      )}
    </div>
  );
};
