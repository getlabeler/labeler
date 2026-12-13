import type { TabContextDraft, TabContextState, TabContextStepInput } from "./tab-context";

/** The latest Tab Context response, with the draft and the tab URL it was computed for. */
export interface StepInputsSnapshot {
  state: TabContextState;
  steps?: readonly TabContextStepInput[];
  /** The draft that the request sent. */
  draft?: TabContextDraft;
  /** The URL of the tab that the request went to. */
  url?: string;
}

/**
 * What the input of the step at `index` depends on: the triggers, the extractions, every
 * earlier step and the step's own source. The step's own parameters (for a lookup, its
 * map) do not change its input.
 */
function inputKey(draft: TabContextDraft, index: number): string {
  const steps = draft.transformations ?? [];
  return JSON.stringify([
    draft.triggers ?? [],
    draft.extractions ?? [],
    steps.slice(0, index),
    steps[index]?.sourceVariable ?? "",
  ]);
}

/** The indexes of the steps whose id appears only once. */
function uniqueIndexById(draft: TabContextDraft): Map<string, number> {
  const seen = new Map<string, number>();
  const duplicate = new Set<string>();
  (draft.transformations ?? []).forEach((step, index) => {
    if (seen.has(step.id)) duplicate.add(step.id);
    else seen.set(step.id, index);
  });
  for (const id of duplicate) seen.delete(id);
  return seen;
}

/**
 * The non-empty input of each step of `draft.transformations` on the active tab,
 * index-aligned, for "Add current value" (specs/06-user-interface/tab-context/spec.md
 * rule 11). A step gets its input only when the latest response is `ready`, was read
 * from `tabUrl`, and nothing that the step's input depends on changed since the request.
 * So a value from an older draft or another tab is never offered, also during the
 * 300 ms debounce, while an edit of the step's own map keeps the value.
 */
export function currentStepInputs(
  draft: TabContextDraft,
  snapshot: StepInputsSnapshot | undefined,
  tabUrl: string | null | undefined
): (string | undefined)[] {
  const steps = draft.transformations ?? [];
  const none = steps.map(() => undefined);
  if (!snapshot || snapshot.state !== "ready" || !snapshot.draft || !snapshot.steps) return none;
  if (!tabUrl || snapshot.url !== tabUrl) return none;

  const requested = uniqueIndexById(snapshot.draft);
  const current = uniqueIndexById(draft);
  return steps.map((step, index) => {
    if (current.get(step.id) !== index) return undefined;
    const then = requested.get(step.id);
    if (then === undefined) return undefined;
    if (inputKey(snapshot.draft!, then) !== inputKey(draft, index)) return undefined;
    const entry = snapshot.steps![then];
    if (!entry || entry.id !== step.id || entry.input !== "value" || !entry.value) return undefined;
    return entry.value;
  });
}
