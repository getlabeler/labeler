/**
 * Pure interaction model of the Reorderable List pattern
 * (specs/06-user-interface/design-system/reorderable-list/spec.md).
 *
 * It holds no DOM or React state. `transition` takes the current state and one
 * user event, and returns the next state plus an optional committed move.
 * A move is committed only on a drop, never on an intermediate step, a cancel,
 * or a drop at the original position.
 */

export interface ReorderContext {
  /** Row keys in the order the consumer currently supplies them. */
  keys: string[];
  /** Short row label used in announcements. */
  labelOf: (key: string) => string;
  /** When true, no row can be lifted or dragged. */
  disabled?: boolean;
}

export interface LiftState {
  /** Key of the lifted row. */
  key: string;
  /** Key order when the row was lifted. Escape returns to it. */
  originKeys: string[];
  /** Key order that is shown while the row is lifted (the preview). */
  order: string[];
}

export type DropEdge = 'before' | 'after';

export interface DragState {
  /** Key of the dragged row. */
  key: string;
  /** Key of the row under the pointer, or null when none. */
  overKey: string | null;
  /** Side of `overKey` where the drop line shows. */
  edge: DropEdge;
}

export interface ReorderState {
  lift: LiftState | null;
  drag: DragState | null;
  /** Text for the polite live region. */
  announcement: string;
}

export type StepDirection = 'up' | 'down' | 'first' | 'last';

export type ReorderEvent =
  | { type: 'grip-click'; key: string }
  | { type: 'step'; direction: StepDirection }
  | { type: 'drop' }
  | { type: 'cancel' }
  | { type: 'external-change' }
  | { type: 'drag-start'; key: string }
  | { type: 'drag-over'; key: string; edge: DropEdge }
  | { type: 'drag-drop' }
  | { type: 'drag-end' };

export interface ReorderMove {
  from: number;
  to: number;
}

export interface ReorderResult {
  state: ReorderState;
  commit?: ReorderMove;
}

export const initialReorderState: ReorderState = { lift: null, drag: null, announcement: '' };

export const EXTERNAL_CHANGE_ANNOUNCEMENT = 'Order changed elsewhere. Lift cancelled.';

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function stepTarget(index: number, length: number, direction: StepDirection): number {
  switch (direction) {
    case 'up':
      return Math.max(0, index - 1);
    case 'down':
      return Math.min(length - 1, index + 1);
    case 'first':
      return 0;
    case 'last':
      return length - 1;
  }
}

/** Final index of a dragged row for a drop line at `edge` of row `overIndex`. */
export function dragTargetIndex(from: number, overIndex: number, edge: DropEdge): number {
  const insertAt = overIndex + (edge === 'after' ? 1 : 0);
  return insertAt > from ? insertAt - 1 : insertAt;
}

const position = (order: string[], key: string) =>
  `position ${order.indexOf(key) + 1} of ${order.length}`;

/** Key order to display: the lift preview, or the consumer's order. */
export function previewOrder(state: ReorderState, keys: string[]): string[] {
  return state.lift ? state.lift.order : keys;
}

function dropLift(state: ReorderState, ctx: ReorderContext): ReorderResult {
  const lift = state.lift;
  if (!lift) return { state };
  const from = lift.originKeys.indexOf(lift.key);
  const to = lift.order.indexOf(lift.key);
  return {
    state: {
      ...state,
      lift: null,
      announcement: `Dropped ${ctx.labelOf(lift.key)} at ${position(lift.order, lift.key)}`,
    },
    commit: from === to ? undefined : { from, to },
  };
}

export function transition(
  state: ReorderState,
  event: ReorderEvent,
  ctx: ReorderContext,
): ReorderResult {
  switch (event.type) {
    case 'grip-click': {
      if (ctx.disabled) return { state };
      if (state.lift?.key === event.key) return dropLift(state, ctx);
      // Only one row is lifted at a time: lifting another row first drops the
      // lifted one. The new lift starts from the order that drop produced.
      const dropped = dropLift(state, ctx);
      const order = state.lift ? [...state.lift.order] : [...ctx.keys];
      return {
        state: {
          lift: { key: event.key, originKeys: order, order },
          drag: null,
          announcement: `Lifted ${ctx.labelOf(event.key)}, ${position(order, event.key)}`,
        },
        commit: dropped.commit,
      };
    }
    case 'step': {
      const lift = state.lift;
      if (!lift) return { state };
      const from = lift.order.indexOf(lift.key);
      const to = stepTarget(from, lift.order.length, event.direction);
      if (to === from) return { state };
      const order = moveItem(lift.order, from, to);
      return {
        state: {
          ...state,
          lift: { ...lift, order },
          announcement: `${ctx.labelOf(lift.key)} moved to ${position(order, lift.key)}`,
        },
      };
    }
    case 'drop':
      return dropLift(state, ctx);
    case 'cancel': {
      const lift = state.lift;
      if (!lift) return { state };
      return {
        state: {
          ...state,
          lift: null,
          announcement: `Cancelled. ${ctx.labelOf(lift.key)} returned to ${position(lift.originKeys, lift.key)}`,
        },
      };
    }
    case 'external-change': {
      if (!state.lift) return { state };
      return { state: { ...state, lift: null, announcement: EXTERNAL_CHANGE_ANNOUNCEMENT } };
    }
    case 'drag-start': {
      if (ctx.disabled) return { state };
      const dropped = dropLift(state, ctx);
      return {
        state: { ...dropped.state, drag: { key: event.key, overKey: null, edge: 'before' } },
        commit: dropped.commit,
      };
    }
    case 'drag-over': {
      const drag = state.drag;
      if (!drag) return { state };
      if (drag.overKey === event.key && drag.edge === event.edge) return { state };
      return { state: { ...state, drag: { ...drag, overKey: event.key, edge: event.edge } } };
    }
    case 'drag-drop': {
      const drag = state.drag;
      if (!drag) return { state };
      const cleared = { ...state, drag: null };
      if (drag.overKey === null) return { state: cleared };
      const from = ctx.keys.indexOf(drag.key);
      const to = dragTargetIndex(from, ctx.keys.indexOf(drag.overKey), drag.edge);
      if (from < 0 || from === to) return { state: cleared };
      const order = moveItem(ctx.keys, from, to);
      return {
        state: {
          ...cleared,
          announcement: `Dropped ${ctx.labelOf(drag.key)} at ${position(order, drag.key)}`,
        },
        commit: { from, to },
      };
    }
    case 'drag-end':
      return state.drag ? { state: { ...state, drag: null } } : { state };
  }
}
