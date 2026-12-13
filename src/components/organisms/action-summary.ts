import type { Action } from "../../schema";
import type { ActionSummary } from "../atoms/ActionChip";
import { getActionChipType } from "../molecules/action-display";

/** Maps stored actions to the chip summary shown on configuration cards. */
export function toActionSummaries(actions: readonly Action[] | undefined): ActionSummary[] {
  return (actions || []).map((a) => ({
    type: getActionChipType(a.type),
    isConditional: Boolean(a.predicate),
    label: a.type === "browser-tab" ? "Tab" : a.type,
  }));
}
