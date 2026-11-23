import type { Action } from "../../schema";
import type { ActionSummary } from "./ConfigurationCard";

/** Maps stored actions to the chip summary shown on configuration cards. */
export function toActionSummaries(actions: readonly Action[] | undefined): ActionSummary[] {
  return (actions || []).map((a) => ({
    type: (a.type === "page_border"
      ? "border"
      : a.type === "banner"
      ? "banner"
      : a.type === "tab" || a.type === "tab_title"
      ? "tab-title"
      : "ribbon") as ActionSummary["type"],
    isConditional: Boolean(a.predicate),
    label: a.type === "tab" ? "Tab" : a.type,
  }));
}
