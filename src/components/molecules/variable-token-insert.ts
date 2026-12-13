export interface VariableInsertResult {
  value: string;
  caret: number;
}

/** Formats a variable name as an action interpolation token (`{{$NAME}}`). */
export function formatActionVariableToken(name: string): string {
  return `{{$${name}}}`;
}

/**
 * Inserts `{{$NAME}}` verbatim with no added spaces:
 * - Replaces the active selection when `selectionStart !== selectionEnd`.
 * - Inserts at the caret when `selectionStart === selectionEnd`.
 * - Appends to the end when `selectionStart` is null/undefined (unfocused input).
 */
export function insertActionVariableToken(
  currentValue: string,
  variableName: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined,
): VariableInsertResult {
  const token = formatActionVariableToken(variableName);
  const len = currentValue.length;
  const rawStart = selectionStart ?? len;
  const rawEnd = selectionEnd ?? rawStart;
  const start = Math.max(0, Math.min(rawStart, len));
  const end = Math.max(start, Math.min(rawEnd, len));

  return {
    value: currentValue.slice(0, start) + token + currentValue.slice(end),
    caret: start + token.length,
  };
}
