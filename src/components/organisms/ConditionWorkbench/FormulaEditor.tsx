import React, { useId, useRef, useState } from "react";
import type { ErrorSpan, PredicateProblem } from "../../../engine/predicates";

export interface FormulaEditorProps {
  value: string;
  onChange: (value: string) => void;
  declaredVariables: readonly string[];
  tabVariablesMap?: Record<string, string | undefined>;
  problem?: PredicateProblem | null;
}

export const FormulaEditor: React.FC<FormulaEditorProps> = ({
  value,
  onChange,
  declaredVariables,
  tabVariablesMap,
  problem,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [caretPos, setCaretPos] = useState<number>(0);
  const [suggestionQuery, setSuggestionQuery] = useState<string | null>(null);
  const [suggestionIndex, setSuggestionIndex] = useState<number>(0);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const errorId = useId();

  // Handle caret change and $ typeahead detection
  const handleSelectOrChange = (
    e: React.SyntheticEvent<HTMLTextAreaElement>
  ) => {
    const target = e.currentTarget;
    const pos = target.selectionStart ?? 0;
    setCaretPos(pos);

    // Detect if caret is directly after $ followed by letters
    const textBefore = target.value.slice(0, pos);
    const match = /\$([a-zA-Z0-9_]*)$/.exec(textBefore);
    if (match) {
      setSuggestionQuery(match[1].toLowerCase());
      setSuggestionIndex(0);
    } else {
      setSuggestionQuery(null);
    }
  };

  const filteredSuggestions = suggestionQuery !== null
    ? declaredVariables.filter((v) => v.toLowerCase().startsWith(suggestionQuery))
    : [];

  const insertVariable = (varName: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;

    // Check if we are replacing a $query from suggestions
    let insertStart = start;
    if (suggestionQuery !== null) {
      const textBefore = value.slice(0, start);
      const match = /\$([a-zA-Z0-9_]*)$/.exec(textBefore);
      if (match) {
        insertStart = start - match[0].length;
      }
    }

    const before = value.slice(0, insertStart);
    const after = value.slice(end);

    // Add space before $ if preceding character is not whitespace or "("
    const needsSpace = before.length > 0 && !/[\s(]$/.test(before);
    const insertText = `${needsSpace ? " " : ""}$${varName}`;

    const newValue = before + insertText + after;
    onChange(newValue);
    setSuggestionQuery(null);

    setTimeout(() => {
      textarea.focus();
      const newCursor = before.length + insertText.length;
      textarea.setSelectionRange(newCursor, newCursor);
      setCaretPos(newCursor);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (filteredSuggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev + 1) % filteredSuggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev - 1 + filteredSuggestions.length) % filteredSuggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertVariable(filteredSuggestions[suggestionIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSuggestionQuery(null);
        return;
      }
    }
  };

  // Compute matching parenthesis if caret is adjacent to ( or )
  let matchingParenPos: number | null = null;
  if (caretPos > 0 && value[caretPos - 1] === "(") {
    let depth = 1;
    for (let i = caretPos; i < value.length; i++) {
      if (value[i] === "(") depth++;
      else if (value[i] === ")") {
        depth--;
        if (depth === 0) {
          matchingParenPos = i;
          break;
        }
      }
    }
  } else if (caretPos < value.length && value[caretPos] === ")") {
    let depth = 1;
    for (let i = caretPos - 1; i >= 0; i--) {
      if (value[i] === ")") depth++;
      else if (value[i] === "(") {
        depth--;
        if (depth === 0) {
          matchingParenPos = i;
          break;
        }
      }
    }
  }

  // Syntax highlighting segments
  const renderHighlighted = () => {
    // Collect error spans
    const errorSpans: ErrorSpan[] = [];
    if (problem) {
      if (problem.kind === "syntax" && problem.span) {
        errorSpans.push(problem.span);
      } else if (problem.kind === "undeclared" && problem.spans) {
        errorSpans.push(...problem.spans);
      }
    }

    // Split text into tokens with color styles
    // Token types: var ($[a-zA-Z0-9_]+), string ('...' | "..."), kw (and|or|xor|not|defined|contains), op (==|!=)
    const tokenRegex = /(\$[a-zA-Z0-9_]+)|('[^']*'?|"[^"]*"?)|\b(and|or|xor|not|defined|contains)\b|(==|!=)|([()])/gi;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const renderPiece = (text: string, start: number, className?: string, keyPrefix?: string) => {
      const end = start + text.length;
      const isError = errorSpans.some((sp) => (sp.start === sp.end && sp.start === start) || (start >= sp.start && end <= sp.end));
      const hasMatchingParen = matchingParenPos !== null && (start === matchingParenPos || (caretPos > 0 && start === caretPos - 1 && value[start] === "(") || (caretPos < value.length && start === caretPos && value[start] === ")"));

      let classes = className ?? "";
      if (isError) classes += " underline decoration-wavy decoration-red-500";
      if (hasMatchingParen) classes += " bg-blue-200 rounded-sm";

      return (
        <span
          key={`${keyPrefix ?? "p"}-${start}`}
          className={classes}
          data-mark-error={isError ? "true" : undefined}
        >
          {text}
        </span>
      );
    };

    while ((match = tokenRegex.exec(value)) !== null) {
      if (match.index > lastIndex) {
        elements.push(
          renderPiece(value.slice(lastIndex, match.index), lastIndex, undefined, "plain")
        );
      }

      let cls = "";
      if (match[1]) cls = "text-purple-600 font-semibold"; // var
      else if (match[2]) cls = "text-emerald-700"; // string
      else if (match[3]) cls = "text-blue-600 font-bold"; // keyword
      else if (match[4]) cls = "text-amber-600 font-bold"; // operator
      else if (match[5]) cls = "text-gray-700 font-bold"; // parens

      elements.push(renderPiece(match[0], match.index, cls, "tok"));
      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < value.length) {
      elements.push(renderPiece(value.slice(lastIndex), lastIndex, undefined, "plain-end"));
    }

    // Empty span at end of input
    const emptySpanAtEnd = errorSpans.some((sp) => sp.start === sp.end && sp.start === value.length);
    if (emptySpanAtEnd) {
      elements.push(
        <span
          key="err-end"
          data-mark-error="true"
          className="inline-block w-1.5 h-3 bg-red-500 animate-pulse ml-0.5"
        />
      );
    }

    return elements;
  };

  return (
    <div className="formula-mode-container">
      <div className="relative font-mono text-xs">
        {/* Decorative syntax highlight layer */}
        <div
          data-testid="predicate-highlight"
          aria-hidden="true"
          className="absolute inset-0 p-2 pointer-events-none whitespace-pre-wrap break-words overflow-hidden border border-transparent font-mono text-xs leading-normal select-none"
          style={{ fontVariantLigatures: "none" }}
        >
          {renderHighlighted()}
        </div>

        {/* Multi-line textarea */}
        <textarea
          ref={textareaRef}
          data-testid="input-action-predicate"
          aria-label="Condition formula"
          aria-describedby={problem ? errorId : undefined}
          className="w-full h-24 p-2 bg-transparent text-transparent caret-gray-800 border rounded font-mono text-xs leading-normal whitespace-pre-wrap break-words resize-y focus:outline-none focus:ring-1 focus:ring-blue-500"
          style={{ fontVariantLigatures: "none" }}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            handleSelectOrChange(e);
          }}
          onSelect={handleSelectOrChange}
          onKeyUp={handleSelectOrChange}
          onClick={handleSelectOrChange}
          onKeyDown={handleKeyDown}
        />
      </div>

      {/* Typeahead Suggestions list */}
      {filteredSuggestions.length > 0 && (
        <div
          data-testid="predicate-suggestions"
          role="menu"
          className="absolute z-20 mt-1 bg-white border border-gray-200 rounded shadow-lg max-h-40 overflow-y-auto text-xs py-1"
        >
          {filteredSuggestions.map((v, i) => (
            <div
              key={v}
              role="menuitem"
              className={`px-3 py-1 cursor-pointer ${
                i === suggestionIndex ? "bg-blue-100 text-blue-900" : "hover:bg-gray-100"
              }`}
              onClick={() => insertVariable(v)}
            >
              ${v}
            </div>
          ))}
        </div>
      )}

      {/* Error message */}
      {problem && (
        <div
          id={errorId}
          data-testid="error-action-predicate"
          style={{ fontSize: "11px", color: "var(--danger-color)", marginTop: "4px" }}
        >
          {problem.message}
        </div>
      )}

      {/* Variable insert buttons */}
      <div className="formula-tokens-drawer">
        <span className="formula-tokens-label">Insert variable:</span>
        {declaredVariables.map((name) => {
          let hint = "";
          if (tabVariablesMap) {
            const val = tabVariablesMap[name];
            if (val === undefined) hint = " (missing)";
            else if (val === "") hint = " (empty)";
            else hint = ` ("${val}")`;
          }
          return (
            <button
              key={name}
              type="button"
              data-testid={`btn-insert-variable-${name}`}
              className="formula-token-pill"
              onClick={() => insertVariable(name)}
            >
              ${name}
              {hint && <span style={{ color: "var(--text-dim)", fontFamily: "var(--font-sans)" }}>{hint}</span>}
            </button>
          );
        })}
      </div>

      {/* Help accordion */}
      <div style={{ marginTop: "12px", fontSize: "11px", color: "var(--text-muted)", borderTop: "1px solid var(--border-subtle)", paddingTop: "8px" }}>
        <button
          type="button"
          data-testid="help-action-predicate"
          style={{ fontWeight: 600, color: "var(--green-dark)", background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", padding: 0 }}
          onClick={() => setIsHelpOpen(!isHelpOpen)}
        >
          <span>{isHelpOpen ? "▾" : "▸"}</span>
          <span>How to write a condition</span>
        </button>

        {isHelpOpen && (
          <div style={{ marginTop: "8px", background: "var(--bg-card)", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-card)", color: "var(--text-main)" }}>
            <p style={{ fontWeight: 600, marginBottom: "6px" }}>
              Values are case-sensitive. A missing value is equal to no text.
            </p>
            <table style={{ width: "100%", textAlign: "left", fontSize: "11px", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", fontWeight: 600, color: "var(--text-muted)" }}>
                  <th style={{ padding: "4px 8px 4px 0" }}>Pattern</th>
                  <th style={{ padding: "4px 0" }}>Description</th>
                </tr>
              </thead>
              <tbody style={{ fontFamily: "var(--font-mono)" }}>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>$V == 'prod'</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>True if $V equals 'prod'</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>$V != 'prod'</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>True if $V does not equal 'prod'</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>$V contains 'x'</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>True if $V contains substring 'x'</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>$V</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>Has a value (set and not empty)</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>$V == ''</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>Is empty (set to empty text)</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>not defined $V</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>Is missing (not set at all)</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>and, or, xor, not</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>Logical operators</td>
                </tr>
                <tr>
                  <td style={{ padding: "4px 8px 4px 0", fontWeight: 700 }}>( )</td>
                  <td style={{ padding: "4px 0", fontFamily: "var(--font-sans)" }}>Explicit grouping for evaluation order</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
