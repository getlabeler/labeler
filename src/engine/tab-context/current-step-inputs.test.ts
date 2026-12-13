import { describe, expect, test } from "bun:test";
import type { Transformation } from "../../schema/configuration";
import { currentStepInputs } from "./current-step-inputs";
import type { TabContextDraft } from "./tab-context";

const lookup = (id: string, sourceVariable: string, map: Record<string, string> = {}) =>
  ({ id, operation: "lookup", sourceVariable, map }) as Transformation;

const base: TabContextDraft = {
  triggers: [{ type: "host", pattern: "state.labeler.test" }],
  extractions: [
    { type: "cookie", key: "twid", targetVariable: "X_ID" },
    { type: "local-storage", key: "env", targetVariable: "ENV" },
  ],
  transformations: [lookup("handle", "X_ID")],
};
const url = "http://state.labeler.test/";
const ready = (draft: TabContextDraft, steps: { id: string; input: "value" | "empty" | "missing"; value?: string }[]) => ({
  state: "ready" as const,
  draft,
  url,
  steps,
});

describe("currentStepInputs (tab-context spec rule 11)", () => {
  test("gives the input of a step on the tab it was read from", () => {
    expect(currentStepInputs(base, ready(base, [{ id: "handle", input: "value", value: "123" }]), url)).toEqual(["123"]);
  });

  // Review finding 1: step ids are free strings, so a plain object lookup reads Object.prototype.
  test.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
    "a step id %p that is an Object.prototype name gives no input",
    (id) => {
      const draft = { ...base, transformations: [lookup(id, "X_ID")] };
      expect(currentStepInputs(draft, { state: "no-match" }, url)).toEqual([undefined]);
      expect(currentStepInputs(draft, ready(draft, [{ id, input: "missing" }]), url)).toEqual([undefined]);
    }
  );

  test("a step id __proto__ with a value gets its value", () => {
    const draft = { ...base, transformations: [lookup("__proto__", "X_ID")] };
    expect(currentStepInputs(draft, ready(draft, [{ id: "__proto__", input: "value", value: "123" }]), url)).toEqual([
      "123",
    ]);
  });

  // Review finding 5: with two steps of the same id, one step must not show the other's input.
  test("duplicate step ids give no input to either step", () => {
    const draft = {
      ...base,
      transformations: [
        { id: "t1", operation: "to-upper", sourceVariable: "X_ID" } as Transformation,
        lookup("t1", "ENV"),
      ],
    };
    const result = currentStepInputs(
      draft,
      ready(draft, [
        { id: "t1", input: "value", value: "123" },
        { id: "t1", input: "missing" },
      ]),
      url
    );
    expect(result).toEqual([undefined, undefined]);
  });

  // Review finding 2: during the 300 ms debounce the last response is for an older draft.
  test("a step whose source changed after the response gives no input", () => {
    const edited = { ...base, transformations: [lookup("handle", "ENV")] };
    expect(currentStepInputs(edited, ready(base, [{ id: "handle", input: "value", value: "123" }]), url)).toEqual([
      undefined,
    ]);
  });

  test("a changed extraction or trigger gives no input", () => {
    const snapshot = ready(base, [{ id: "handle", input: "value", value: "123" }]);
    const newExtraction = { ...base, extractions: [{ type: "cookie", key: "c_user", targetVariable: "X_ID" }] } as TabContextDraft;
    const newTrigger = { ...base, triggers: [{ type: "host", pattern: "other.labeler.test" }] } as TabContextDraft;
    expect(currentStepInputs(newExtraction, snapshot, url)).toEqual([undefined]);
    expect(currentStepInputs(newTrigger, snapshot, url)).toEqual([undefined]);
  });

  test("a changed earlier step gives no input to the steps after it", () => {
    const two = { ...base, transformations: [lookup("first", "X_ID", { a: "b" }), lookup("handle", "X_ID")] };
    const snapshot = ready(two, [
      { id: "first", input: "value", value: "123" },
      { id: "handle", input: "value", value: "123" },
    ]);
    const edited = { ...two, transformations: [lookup("first", "X_ID", { "123": "x" }), lookup("handle", "X_ID")] };
    expect(currentStepInputs(edited, snapshot, url)).toEqual(["123", undefined]);
  });

  test("another tab URL gives no input", () => {
    const snapshot = ready(base, [{ id: "handle", input: "value", value: "123" }]);
    expect(currentStepInputs(base, snapshot, "http://state.labeler.test/other")).toEqual([undefined]);
  });

  // Keeps the button while a refresh caused by the step's own map runs (review finding 6).
  test("the step's own map edit keeps its input while the refresh is loading", () => {
    const snapshot = ready(base, [{ id: "handle", input: "value", value: "123" }]);
    const typed = { ...base, transformations: [lookup("handle", "X_ID", { "123": "@Brand" })] };
    // The hook keeps the last response (state "ready") while the refresh for the new map loads.
    expect(currentStepInputs(typed, snapshot, url)).toEqual(["123"]);
  });

  test("a reorder that changes the earlier steps of a step gives no input", () => {
    const two = { ...base, transformations: [lookup("a", "X_ID"), lookup("b", "ENV")] };
    const snapshot = ready(two, [
      { id: "a", input: "value", value: "123" },
      { id: "b", input: "value", value: "staging" },
    ]);
    const swapped = { ...base, transformations: [lookup("b", "ENV"), lookup("a", "X_ID")] };
    // b now has no earlier step, a now has b before it: both differ from the response.
    expect(currentStepInputs(swapped, snapshot, url)).toEqual([undefined, undefined]);
  });

  test("no-match, unavailable, empty and missing inputs give nothing", () => {
    expect(currentStepInputs(base, { state: "no-match" }, url)).toEqual([undefined]);
    expect(currentStepInputs(base, { state: "unavailable" }, url)).toEqual([undefined]);
    expect(currentStepInputs(base, ready(base, [{ id: "handle", input: "empty" }]), url)).toEqual([undefined]);
    expect(currentStepInputs(base, ready(base, [{ id: "handle", input: "missing" }]), url)).toEqual([undefined]);
  });
});
