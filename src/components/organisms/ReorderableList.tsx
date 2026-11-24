import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  initialReorderState,
  previewOrder,
  transition,
  dropLineFor,
  type ReorderContext,
  type ReorderEvent,
  type ReorderState,
} from './reorderable-list-machine';

export const GRIP_LABEL = 'Drag, or click to move with arrow keys';
export const LIFT_HINT = '↑↓ move · Enter drop · Esc cancel';

/** Per-row information passed to `renderRow`. */
export interface ReorderableRowState {
  /** Index of the item in the consumer's `items` array. */
  index: number;
  /** Index at which the row is shown now (differs from `index` while a row is lifted and moved). */
  position: number;
  isLifted: boolean;
  isDragging: boolean;
  isDragOver: boolean;
}

export interface ReorderableListProps<T> {
  /** Rows in their committed order. */
  items: readonly T[];
  /** Entity name used in test IDs, e.g. `config` or `action`. */
  entity: string;
  /**
   * Stable, unique row key used in test IDs, e.g. a configuration `id` or `String(index)`.
   * With index keys, the consumer must keep its item objects when it applies a move
   * (for example with `moveItem`), so a lift that follows a drop can find its rows again.
   */
  getKey: (item: T, index: number) => string;
  /** Short row label for announcements, e.g. the configuration name or `"Action #2 Banner"`. */
  getLabel: (item: T, index: number) => string;
  /** Renders the row content to the right of the grip. The content keeps its own click behavior. */
  renderRow: (item: T, row: ReorderableRowState) => React.ReactNode;
  /**
   * Called once per drop that changes the order, with indexes into `items`.
   * Never called for intermediate steps, a cancel, or a drop at the original position.
   * The consumer applies the move (for example, save to storage or update a form).
   */
  onReorder: (from: number, to: number) => void;
  /**
   * Called when the in-progress (uncommitted) order changes while a row is lifted.
   * `order` lists indexes into `items` in the order that is shown, or is `null`
   * when no lift is in progress (after a drop, cancel or external change).
   * Use it to preview the effect of a move; never commit it.
   */
  onPreviewChange?: (order: number[] | null) => void;
  /** Disables every grip: no row can be lifted or dragged. The consumer shows the reason. */
  disabled?: boolean;
  /**
   * Summary of the item content that is not the order (for example a hash of the stored data).
   * When it changes while a row is lifted, the lift is cancelled as a change from elsewhere.
   * Order changes are detected from the keys and need no token.
   */
  changeToken?: string;
  /** Accessible name of the list. */
  ariaLabel?: string;
  className?: string;
  /** Seeds the interaction state. For stories and static tests only. */
  initialState?: ReorderState;
}

const LIFTED_ROW = Symbol('lifted-row');

const isInside = (node: unknown, container: Element | null | undefined) =>
  !!container && node instanceof Node && container.contains(node);

/** Joins the class names that are set. */
const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/**
 * ReorderableList: the project-wide Reorderable List pattern
 * (specs/06-user-interface/design-system/reorderable-list/spec.md).
 *
 * Pure presentational organism. It never calls `chrome.*` or storage.
 *
 * - Drag the grip (`<entity>-drag-handle-<key>`) to move a row (native drag).
 * - Click the grip, or press Space/Enter on it, to lift the row. While lifted,
 *   ArrowUp/ArrowDown or the chevrons (`btn-move-up|down-<entity>-<key>`) step it,
 *   Home/End jump to the ends, Enter/Space/second grip click/click outside/focus
 *   leaving drops it, and Escape cancels.
 * - The list shows the in-progress order at once. `onPreviewChange(order)` exposes it
 *   (indexes into `items`, or `null` when settled), and `renderRow` receives each
 *   row's shown `position` next to its `index`.
 * - `onReorder(from, to)` fires once per drop that changes the order.
 * - If the item keys (or `changeToken`) change from outside while a row is lifted, the
 *   lift is cancelled without a move and `<entity>-reorder-status` announces
 *   "Order changed elsewhere. Lift cancelled.".
 */
export function ReorderableList<T>({
  items,
  entity,
  getKey,
  getLabel,
  renderRow,
  onReorder,
  onPreviewChange,
  disabled = false,
  changeToken,
  ariaLabel,
  className,
  initialState = initialReorderState,
}: ReorderableListProps<T>) {
  const keys = items.map((item, index) => getKey(item, index));
  const indexByKey = new Map(keys.map((key, index) => [key, index]));
  const ctx: ReorderContext = {
    keys,
    items,
    disabled,
    labelOf: (key) => {
      const index = indexByKey.get(key);
      return index === undefined ? key : getLabel(items[index], index);
    },
  };

  const [state, setState] = useState<ReorderState>(initialState);
  const [seenItems, setSeenItems] = useState(items);
  const [seenToken, setSeenToken] = useState(changeToken);
  // Row key whose grip gets focus after the next render, or LIFTED_ROW for the lifted
  // row's grip (its key can change when index keys are renamed after a drop).
  const pendingFocusKey = useRef<string | typeof LIFTED_ROW | null>(null);

  // A lift follows a move it committed, but cannot survive another change from
  // outside (key order or `changeToken`), or the list being disabled.
  let current = state;
  if (seenItems !== items) {
    setSeenItems(items);
    const synced = transition(current, { type: 'items-changed' }, ctx).state;
    if (synced !== current) {
      current = synced;
      setState(current);
    }
  }
  if (seenToken !== changeToken) {
    setSeenToken(changeToken);
    if (current.lift) {
      current = transition(current, { type: 'external-change' }, ctx).state;
      setState(current);
    }
  }
  if (disabled && current.lift) {
    current = transition(current, { type: 'cancel' }, ctx).state;
    setState(current);
  }

  const stateRef = useRef(current);
  const ctxRef = useRef(ctx);
  const onReorderRef = useRef(onReorder);
  const onPreviewRef = useRef(onPreviewChange);
  const listRef = useRef<HTMLUListElement>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const gripRefs = useRef(new Map<string, HTMLButtonElement>());
  const lastPreview = useRef<string | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // A blur check that is still waiting must not dispatch after unmount.
  useEffect(() => () => clearTimeout(blurTimer.current), []);

  useLayoutEffect(() => {
    stateRef.current = current;
    ctxRef.current = ctx;
    onReorderRef.current = onReorder;
    onPreviewRef.current = onPreviewChange;
    // Keyboard focus stays on the grip of the moved row after every step, drop and cancel.
    const pending = pendingFocusKey.current;
    const focusKey = pending === LIFTED_ROW ? (current.lift?.key ?? null) : pending;
    if (pending !== null) {
      pendingFocusKey.current = null;
      const grip = focusKey === null ? undefined : gripRefs.current.get(focusKey);
      if (grip && document.activeElement !== grip) grip.focus();
    }
  });

  const dispatch = (event: ReorderEvent, focusKey?: string) => {
    const result = transition(stateRef.current, event, ctxRef.current);
    stateRef.current = result.state;
    if (focusKey !== undefined) {
      pendingFocusKey.current = result.state.lift?.key === focusKey ? LIFTED_ROW : focusKey;
    }
    setState(result.state);
    if (result.commit) onReorderRef.current(result.commit.from, result.commit.to);
  };

  const shownKeys = previewOrder(current, keys);
  const lift = current.lift;
  const drag = current.drag;

  // Expose the in-progress order to the consumer.
  const previewSignature = lift ? shownKeys.join('\u0000') : null;
  useEffect(() => {
    if (previewSignature === lastPreview.current) return;
    lastPreview.current = previewSignature;
    const lifted = stateRef.current.lift;
    const { keys: liveKeys } = ctxRef.current;
    onPreviewRef.current?.(
      lifted ? lifted.order.map((key) => liveKeys.indexOf(key)).filter((index) => index >= 0) : null,
    );
  }, [previewSignature]);

  // While a row is lifted, a press outside it drops it. Grips are excluded: the
  // grip click itself drops the lifted row before it lifts another one.
  const liftedKey = lift?.key ?? null;
  useEffect(() => {
    if (liftedKey === null) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (isInside(target, rowRefs.current.get(liftedKey))) return;
      if (target instanceof Element && target.closest('[data-reorder-grip]') && isInside(target, listRef.current)) return;
      dispatch({ type: 'drop' });
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
    // `dispatch` is left out on purpose: it reads only refs, so a stale copy is safe.
  }, [liftedKey]);

  const handleRowBlur = (key: string) => {
    if (stateRef.current.lift?.key !== key) return;
    // Wait for focus to settle: a re-ordered row is refocused in a layout effect.
    clearTimeout(blurTimer.current);
    blurTimer.current = setTimeout(() => {
      const lifted = stateRef.current.lift;
      if (!lifted || lifted.key !== key) return;
      if (isInside(document.activeElement, rowRefs.current.get(key))) return;
      dispatch({ type: 'drop' });
    }, 0);
  };

  const handleGripKeyDown = (event: React.KeyboardEvent, key: string) => {
    if (stateRef.current.lift?.key !== key) return;
    const direction = ({ ArrowUp: 'up', ArrowDown: 'down', Home: 'first', End: 'last' } as const)[
      event.key as 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'
    ];
    if (direction) {
      event.preventDefault();
      dispatch({ type: 'step', direction }, key);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dispatch({ type: 'cancel' }, key);
    }
  };

  const handleDragStart = (event: React.DragEvent, key: string) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    try {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', key);
      const row = rowRefs.current.get(key);
      if (row) event.dataTransfer.setDragImage(row, 16, 16);
    } catch {
      // Some environments restrict dataTransfer; the drag still works through state.
    }
    dispatch({ type: 'drag-start', key });
  };

  const handleRowDragOver = (event: React.DragEvent<HTMLLIElement>, key: string) => {
    if (!stateRef.current.drag) return;
    event.preventDefault();
    try {
      event.dataTransfer.dropEffect = 'move';
    } catch {
      // Ignore.
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const edge = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    dispatch({ type: 'drag-over', key, edge });
  };

  const handleListDragOver = (event: React.DragEvent) => {
    if (stateRef.current.drag) event.preventDefault();
  };

  const handleListDrop = (event: React.DragEvent) => {
    if (!stateRef.current.drag) return;
    event.preventDefault();
    dispatch({ type: 'drag-drop' });
  };

  const dropLine = dropLineFor(drag, keys);
  const listClassName = cx('reorderable-list', disabled && 'is-disabled', className);

  return (
    <div className="reorderable-list-wrap">
      <ul
        ref={listRef}
        className={listClassName}
        aria-label={ariaLabel}
        onDragOver={handleListDragOver}
        onDrop={handleListDrop}
      >
        {shownKeys.map((key, position) => {
          const index = indexByKey.get(key);
          if (index === undefined) return null;
          const item = items[index];
          const isLifted = lift?.key === key;
          const isDragging = drag?.key === key;
          const isDragOver = !!drag && drag.overKey === key && drag.key !== key;
          const rowClassName = cx(
            'reorderable-row',
            isLifted && 'is-lifted',
            isDragging && 'is-dragging',
            isDragOver && 'is-drag-over',
          );
          const isFirst = position === 0;
          const isLast = position === shownKeys.length - 1;
          const label = getLabel(item, index);

          return (
            <li
              key={key}
              ref={(node) => {
                if (node) rowRefs.current.set(key, node);
                else rowRefs.current.delete(key);
              }}
              className={rowClassName}
              data-testid={`${entity}-row-${key}`}
              onDragOver={(event) => handleRowDragOver(event, key)}
              onBlur={() => handleRowBlur(key)}
            >
              {dropLine?.key === key && (
                <span
                  className={`reorderable-drop-line is-${dropLine.edge}`}
                  data-testid={`${entity}-drop-line`}
                  aria-hidden="true"
                />
              )}
              <div className="reorderable-grip-col" onKeyDown={(event) => handleGripKeyDown(event, key)}>
                {isLifted && (
                  <button
                    type="button"
                    className="reorderable-chevron"
                    data-testid={`btn-move-up-${entity}-${key}`}
                    aria-label={`Move ${label} up`}
                    disabled={isFirst}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => dispatch({ type: 'step', direction: 'up' }, key)}
                  >
                    ˄
                  </button>
                )}
                <button
                  type="button"
                  ref={(node) => {
                    if (node) gripRefs.current.set(key, node);
                    else gripRefs.current.delete(key);
                  }}
                  className="reorderable-grip"
                  data-testid={`${entity}-drag-handle-${key}`}
                  data-reorder-grip=""
                  aria-label={`Reorder ${label}. ${GRIP_LABEL}`}
                  title={GRIP_LABEL}
                  aria-pressed={isLifted}
                  disabled={disabled}
                  draggable={!disabled}
                  onClick={() => dispatch({ type: 'grip-click', key }, key)}
                  onDragStart={(event) => handleDragStart(event, key)}
                  onDragEnd={() => dispatch({ type: 'drag-end' })}
                >
                  <span aria-hidden="true">⠿</span>
                </button>
                {isLifted && (
                  <button
                    type="button"
                    className="reorderable-chevron"
                    data-testid={`btn-move-down-${entity}-${key}`}
                    aria-label={`Move ${label} down`}
                    disabled={isLast}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => dispatch({ type: 'step', direction: 'down' }, key)}
                  >
                    ˅
                  </button>
                )}
              </div>
              <div className="reorderable-row-content">
                {renderRow(item, { index, position, isLifted, isDragging, isDragOver })}
              </div>
              {isLifted && (
                <span className="reorderable-hint" aria-hidden="true">
                  {LIFT_HINT}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div
        className="reorderable-status"
        role="status"
        aria-live="polite"
        data-testid={`${entity}-reorder-status`}
      >
        {current.announcement}
      </div>
    </div>
  );
}
