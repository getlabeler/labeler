import { describe, expect, it } from "bun:test";
import type { Action } from "../../schema";
import { createActionDraft } from "./action-draft";
import {
  actionListEditorReducer as reduce,
  actionListStateFor,
  newActionListState,
  placeAction,
  type ActionListEditorState,
} from "./action-list-editor";

const border = { type: "page_border", color: "#f00" } as Action;
const banner = { type: "banner", content: "B" } as Action;
const title = { type: "tab_title", text: "T" } as Action;

const editing = (index: number | null, actions: Action[] = [border, banner, title]): ActionListEditorState => ({
  actions,
  editingIndex: index,
  isEditorOpen: true,
  draft: createActionDraft(),
  error: null,
});

describe("initial states", () => {
  it("a new configuration opens the editor on a new page border", () => {
    expect(newActionListState()).toMatchObject({ actions: [], editingIndex: null, isEditorOpen: true });
    expect(newActionListState().draft.actionType).toBe("page_border");
  });

  it("a configuration with one action opens that action in the editor", () => {
    expect(actionListStateFor([banner])).toMatchObject({ editingIndex: 0, isEditorOpen: true });
    expect(actionListStateFor([banner]).draft.actionType).toBe("banner");
  });

  it("a configuration with zero or several actions keeps the editor closed", () => {
    expect(actionListStateFor([])).toMatchObject({ isEditorOpen: false, editingIndex: null });
    expect(actionListStateFor([border, banner])).toMatchObject({ isEditorOpen: false, editingIndex: null });
  });
});

describe("placeAction", () => {
  it("replaces the edited action and keeps it disabled", () => {
    const next = placeAction([border, { ...banner, isActive: false }], 1, { type: "banner", content: "X" } as Action);
    expect(next[1]).toEqual({ type: "banner", content: "X", isActive: false });
  });

  it("appends a new action, and also when the index is out of range", () => {
    expect(placeAction([border], null, banner)).toEqual([border, banner]);
    expect(placeAction([border], 5, banner)).toEqual([border, banner]);
  });
});

describe("actionListEditorReducer", () => {
  it("add opens an empty editor and clears the error", () => {
    const s = reduce({ ...editing(1), error: "x", isEditorOpen: false }, { type: "add" });
    expect(s).toMatchObject({ editingIndex: null, isEditorOpen: true, error: null });
  });

  it("edit loads the action into the draft", () => {
    const s = reduce(editing(null), { type: "edit", index: 1 });
    expect(s).toMatchObject({ editingIndex: 1, isEditorOpen: true });
    expect(s.draft.actionType).toBe("banner");
  });

  it("delete of the edited action closes the editor", () => {
    const s = reduce({ ...editing(1), error: "x" }, { type: "delete", index: 1 });
    expect(s).toMatchObject({ actions: [border, title], isEditorOpen: false, editingIndex: null, error: null });
  });

  it("delete above the edited action moves the editor up one place", () => {
    expect(reduce(editing(2), { type: "delete", index: 0 }).editingIndex).toBe(1);
    expect(reduce(editing(0), { type: "delete", index: 2 }).editingIndex).toBe(0);
  });

  it("clone puts a copy after the original and moves a lower editor down", () => {
    const s = reduce(editing(2), { type: "clone", index: 0 });
    expect(s.actions).toEqual([border, border, banner, title]);
    expect(s.actions[1]).not.toBe(border);
    expect(s.editingIndex).toBe(3);
    expect(reduce(editing(0), { type: "clone", index: 0 }).editingIndex).toBe(0);
  });

  it("clone of a missing index changes nothing", () => {
    const s = editing(null);
    expect(reduce(s, { type: "clone", index: 9 })).toBe(s);
  });

  it("toggle-active disables, then enables without an isActive key", () => {
    const off = reduce(editing(null), { type: "toggle-active", index: 0 });
    expect(off.actions[0]).toEqual({ ...border, isActive: false });
    const on = reduce(off, { type: "toggle-active", index: 0 });
    expect(on.actions[0]).toEqual(border);
  });

  it("reorder moves the action and keeps the editor on it", () => {
    const s = reduce(editing(0), { type: "reorder", from: 0, to: 2 });
    expect(s.actions).toEqual([banner, title, border]);
    expect(s.editingIndex).toBe(2);
  });

  it("commit puts the action in place and closes the editor", () => {
    const s = reduce({ ...editing(null), error: "x" }, { type: "commit", action: banner });
    expect(s).toMatchObject({ isEditorOpen: false, editingIndex: null, error: null });
    expect(s.actions).toHaveLength(4);
  });

  it("cancel closes the editor and keeps the actions", () => {
    const s = reduce({ ...editing(1), error: "x" }, { type: "cancel" });
    expect(s).toMatchObject({ actions: [border, banner, title], isEditorOpen: false, editingIndex: null, error: null });
  });

  it("patch-draft and set-error change only their field", () => {
    const s = reduce(editing(null), { type: "patch-draft", patch: { bannerText: "Hi" } });
    expect(s.draft.bannerText).toBe("Hi");
    expect(reduce(s, { type: "set-error", error: "bad" }).error).toBe("bad");
  });
});
