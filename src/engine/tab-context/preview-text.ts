/**
 * Fills Tab Context values into the text of an action preview
 * (specs/06-user-interface/tab-context/spec.md rule 10).
 *
 * Only `{{$NAME}}` / `{{NAME}}` tokens for a declared variable with a value (or an empty
 * value) are filled in. Every other token stays as typed: the preview never reads the page.
 */
import type { TabContextState } from "./tab-context";

const TOKEN = /\{\{\s*(\$?)([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function fillPreviewText(
  text: string,
  state: TabContextState | undefined,
  variablesMap: Readonly<Record<string, string | undefined>> | undefined
): string {
  if (state !== "ready" || !variablesMap || !text) return text;
  return text.replace(TOKEN, (token, _dollar: string, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(variablesMap, name)) return token;
    const value = variablesMap[name];
    return value === undefined ? token : value;
  });
}
