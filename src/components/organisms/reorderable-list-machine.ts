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
  /**
   * The consumer's items, in the same order as `keys`. Used only to see whether the
   * consumer applied a committed move when its keys are array indexes.
   */
  items?: readonly unknown[];
}

/**
 * A move that was committed when this lift started (lifting a second row drops the
 * first). Until the consumer applies the move, the lift uses the keys from before it.
 */
export interface PendingMove {
  /** Keys before the move. */
  keysBefore: string[];
  /** The order after the move, in the keys from before the move. */
  orderAfter: string[];
  /** Items in the order after the move. */
  itemsAfter?: readonly unknown[];
}

export interface LiftState {
  /** Key of the lifted row. */
  key: string;
  /** Key order when the row was lifted. Escape returns to it. */
  originKeys: string[];
  /** Key order that is shown while the row is lifted (the preview). */
  order: string[];
  /** Set while the move committed at the start of this lift is not yet applied by the consumer. */
  pendingMove?: PendingMove;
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
  | { type: 'items-changed' }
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

/** Index that the item at `index` has after `moveItem(list, from, to)`. */
export function movedIndex(index: number, from: number, to: number): number {
  if (index === from) return to;
  if (from < index && index <= to) return index - 1;
  if (to <= index && index < from) return index + 1;
  return index;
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

/**
 * Where the drop line shows during a drag: at `edge` of the row under the
 * pointer, but only when a drop there would change the order. Null otherwise.
 */
export function dropLineFor(
  drag: DragState | null,
  keys: readonly string[],
): { key: string; edge: DropEdge } | null {
  if (!drag?.overKey) return null;
  const from = keys.indexOf(drag.key);
  const over = keys.indexOf(drag.overKey);
  if (from < 0 || over < 0 || dragTargetIndex(from, over, drag.edge) === from) return null;
  return { key: drag.overKey, edge: drag.edge };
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

const sameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * Keeps a lift in step with the consumer's keys and items after they change.
 * - A lift that started with a pending move waits until the consumer applies it.
 *   When the keys are array indexes, the applied move gives rows new keys, so the
 *   lift is renamed to the post-move keys.
 * - Any other change of the key order cancels the lift without a move.
 */
function syncLift(state: ReorderState, ctx: ReorderContext): ReorderState {
  const lift = state.lift;
  if (!lift) return state;
  const pending = lift.pendingMove;
  if (pending) {
    // Stable keys: the keys follow the items, so the lift is already right.
    if (sameList(ctx.keys, pending.orderAfter)) {
      return { ...state, lift: { key: lift.key, originKeys: lift.originKeys, order: lift.order } };
    }
    // Index keys: the items moved, the keys stayed. Rename each key to its post-move key.
    if (ctx.items && pending.itemsAfter && sameList(ctx.items, pending.itemsAfter)) {
      const rename = (key: string) => ctx.keys[pending.orderAfter.indexOf(key)] ?? key;
      const key = rename(lift.key);
      const order = lift.order.map(rename);
      return {
        ...state,
        lift: { key, originKeys: [...ctx.keys], order },
        // Index labels (for example "Action #2") changed with the move.
        announcement: `Lifted ${ctx.labelOf(key)}, ${position(order, key)}`,
      };
    }
    // Not applied yet.
    if (sameList(ctx.keys, pending.keysBefore)) return state;
  } else if (sameList(ctx.keys, lift.originKeys)) {
    return state;
  }
  return { ...state, lift: null, announcement: EXTERNAL_CHANGE_ANNOUNCEMENT };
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
      const pendingMove: PendingMove | undefined = dropped.commit
        ? {
            keysBefore: [...ctx.keys],
            orderAfter: order,
            itemsAfter: ctx.items && order.map((key) => ctx.items![ctx.keys.indexOf(key)]),
          }
        : undefined;
      return {
        state: {
          lift: { key: event.key, originKeys: order, order, ...(pendingMove && { pendingMove }) },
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
    case 'items-changed':
      return { state: syncLift(state, ctx) };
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
