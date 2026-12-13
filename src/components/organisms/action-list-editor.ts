/**
 * State of the configuration form's action list and its inline action editor, as a pure reducer.
 * All changes here touch only the unsaved form; storage changes on Save Configuration
 * (specs/06-user-interface/multiple-actions/spec.md).
 */
import type { Action } from "../../schema/configuration";
import { isEnabled } from "../../schema/values";
import {
  createActionDraft,
  draftFromAction,
  newActionId,
  withEnabledState,
  type ActionDraft,
} from "./action-draft";
import { moveItem, movedIndex } from "./reorderable-list-machine";

export interface ActionListEditorState {
  actions: Action[];
  /** The action in the open editor, or null for a new action. */
  editingIndex: number | null;
  isEditorOpen: boolean;
  draft: ActionDraft;
  error: string | null;
}

export type ActionListEditorEvent =
  | { type: "add" }
  | { type: "edit"; index: number }
  | { type: "delete"; index: number }
  | { type: "clone"; index: number }
  | { type: "toggle-active"; index: number }
  | { type: "reorder"; from: number; to: number }
  | { type: "patch-draft"; patch: Partial<ActionDraft> }
  | { type: "set-error"; error: string | null }
  | { type: "commit"; action: Action }
  | { type: "cancel" };

/** The state of a new configuration: no actions, and the editor open on a new page border. */
export function newActionListState(): ActionListEditorState {
  return { actions: [], editingIndex: null, isEditorOpen: true, draft: createActionDraft("page-border"), error: null };
}

/** The state of an edited configuration. A single action opens in the editor at once. */
export function actionListStateFor(actions: Action[]): ActionListEditorState {
  if (actions.length === 1) {
    return { actions: [...actions], editingIndex: 0, isEditorOpen: true, draft: draftFromAction(actions[0]), error: null };
  }
  return { actions: [...actions], editingIndex: null, isEditorOpen: false, draft: createActionDraft("page-border"), error: null };
}

/**
 * Puts a built action into the list: it replaces the edited action (and keeps its enabled
 * state, because the editor has no on/off field), or it goes at the end.
 */
export function placeAction(actions: Action[], editingIndex: number | null, action: Action): Action[] {
  if (editingIndex !== null && editingIndex < actions.length) {
    const next = [...actions];
    next[editingIndex] = withEnabledState(action, isEnabled(actions[editingIndex]));
    return next;
  }
  return [...actions, action];
}

const closed = { isEditorOpen: false, editingIndex: null, error: null } as const;

export function actionListEditorReducer(
  state: ActionListEditorState,
  event: ActionListEditorEvent
): ActionListEditorState {
  switch (event.type) {
    case "add":
      return { ...state, editingIndex: null, isEditorOpen: true, draft: createActionDraft("page-border"), error: null };

    case "edit": {
      const action = state.actions[event.index];
      return {
        ...state,
        editingIndex: event.index,
        isEditorOpen: true,
        ...(action ? { draft: draftFromAction(action), error: null } : {}),
      };
    }

    case "delete": {
      const actions = state.actions.filter((_, i) => i !== event.index);
      if (state.editingIndex === event.index) {
        return { ...state, ...closed, actions };
      }
      const editingIndex =
        state.editingIndex !== null && state.editingIndex > event.index ? state.editingIndex - 1 : state.editingIndex;
      return { ...state, actions, editingIndex };
    }

    case "clone": {
      const { index } = event;
      if (index < 0 || index >= state.actions.length) return state;
      const cloned: Action = { ...state.actions[index], id: newActionId() };
      const actions = [...state.actions.slice(0, index + 1), cloned, ...state.actions.slice(index + 1)];
      // The copy goes in after the original, so an open editor below it moves down one place.
      const editingIndex =
        state.editingIndex !== null && state.editingIndex > index ? state.editingIndex + 1 : state.editingIndex;
      return { ...state, actions, editingIndex };
    }

    case "toggle-active":
      return {
        ...state,
        actions: state.actions.map((action, i) =>
          i === event.index ? withEnabledState(action, !isEnabled(action)) : action
        ),
      };

    case "reorder":
      if (event.from === event.to) return state;
      return {
        ...state,
        actions: moveItem(state.actions, event.from, event.to),
        // Keep an open inline editor attached to the same action.
        editingIndex: state.editingIndex === null ? null : movedIndex(state.editingIndex, event.from, event.to),
      };

    case "patch-draft":
      return { ...state, draft: { ...state.draft, ...event.patch } };

    case "set-error":
      return { ...state, error: event.error };

    case "commit":
      return { ...state, ...closed, actions: placeAction(state.actions, state.editingIndex, event.action) };

    case "cancel":
      return { ...state, ...closed };
  }
}
