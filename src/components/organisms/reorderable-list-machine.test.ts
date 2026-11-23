import { describe, it, expect } from 'bun:test';
import {
  initialReorderState,
  previewOrder,
  transition,
  type ReorderContext,
  type ReorderEvent,
  type ReorderState,
} from './reorderable-list-machine';

// Background: a Reorderable List with rows "A", "B", "C" in that order.
const ctx: ReorderContext = { keys: ['A', 'B', 'C'], labelOf: (key) => key };

/** Runs events in sequence; returns the final state and every commit. */
function run(events: ReorderEvent[], context: ReorderContext = ctx, start: ReorderState = initialReorderState) {
  let state = start;
  const commits: Array<{ from: number; to: number }> = [];
  for (const event of events) {
    const result = transition(state, event, context);
    state = result.state;
    if (result.commit) commits.push(result.commit);
  }
  return { state, commits, order: previewOrder(state, context.keys) };
}

describe('Reorderable List interaction', () => {
  it('lifts a row with a grip click and announces it', () => {
    const { state, commits } = run([{ type: 'grip-click', key: 'B' }]);
    expect(state.lift?.key).toBe('B');
    expect(state.announcement).toBe('Lifted B, position 2 of 3');
    expect(commits).toEqual([]);
  });

  it('moves a lifted row with ArrowUp without committing, then commits once on drop', () => {
    const stepped = run([{ type: 'grip-click', key: 'B' }, { type: 'step', direction: 'up' }]);
    expect(stepped.order).toEqual(['B', 'A', 'C']);
    expect(stepped.commits).toEqual([]);
    expect(stepped.state.announcement).toBe('B moved to position 1 of 3');

    const dropped = run([{ type: 'grip-click', key: 'B' }, { type: 'step', direction: 'up' }, { type: 'drop' }]);
    expect(dropped.state.lift).toBeNull();
    expect(dropped.commits).toEqual([{ from: 1, to: 0 }]);
    expect(dropped.state.announcement).toBe('Dropped B at position 1 of 3');
  });

  it('cancels a lift with Escape: original order, no move, announcement', () => {
    const { state, commits, order } = run([
      { type: 'grip-click', key: 'A' },
      { type: 'step', direction: 'down' },
      { type: 'step', direction: 'down' },
      { type: 'cancel' },
    ]);
    expect(order).toEqual(['A', 'B', 'C']);
    expect(state.lift).toBeNull();
    expect(commits).toEqual([]);
    expect(state.announcement).toBe('Cancelled. A returned to position 1 of 3');
  });

  it('jumps to the ends with Home and End', () => {
    expect(run([{ type: 'grip-click', key: 'B' }, { type: 'step', direction: 'last' }]).order).toEqual(['A', 'C', 'B']);
    expect(
      run([
        { type: 'grip-click', key: 'B' },
        { type: 'step', direction: 'last' },
        { type: 'step', direction: 'first' },
      ]).order,
    ).toEqual(['B', 'A', 'C']);
  });

  it('does nothing past the boundaries', () => {
    const first = run([{ type: 'grip-click', key: 'A' }, { type: 'step', direction: 'up' }, { type: 'step', direction: 'first' }]);
    expect(first.order).toEqual(['A', 'B', 'C']);
    expect(first.state.announcement).toBe('Lifted A, position 1 of 3');
    const last = run([{ type: 'grip-click', key: 'C' }, { type: 'step', direction: 'down' }, { type: 'step', direction: 'last' }]);
    expect(last.order).toEqual(['A', 'B', 'C']);
  });

  it('reports nothing for a drop at the original position', () => {
    const { commits, state } = run([
      { type: 'grip-click', key: 'B' },
      { type: 'step', direction: 'up' },
      { type: 'step', direction: 'down' },
      { type: 'drop' },
    ]);
    expect(commits).toEqual([]);
    expect(state.lift).toBeNull();
  });

  it('drops with a second click on the same grip', () => {
    const { commits, state } = run([
      { type: 'grip-click', key: 'C' },
      { type: 'step', direction: 'up' },
      { type: 'grip-click', key: 'C' },
    ]);
    expect(state.lift).toBeNull();
    expect(commits).toEqual([{ from: 2, to: 1 }]);
  });

  it('drops the lifted row first when another row is lifted', () => {
    const { commits, state, order } = run([
      { type: 'grip-click', key: 'A' },
      { type: 'step', direction: 'down' },
      { type: 'grip-click', key: 'C' },
    ]);
    expect(commits).toEqual([{ from: 0, to: 1 }]);
    expect(state.lift?.key).toBe('C');
    expect(order).toEqual(['B', 'A', 'C']);
    expect(state.announcement).toBe('Lifted C, position 3 of 3');
  });

  it('cannot lift while reordering is disabled', () => {
    const { state } = run([{ type: 'grip-click', key: 'A' }], { ...ctx, disabled: true });
    expect(state.lift).toBeNull();
  });

  describe('pointer drag', () => {
    it('drags C above A: dragging and drop-line state, then exactly one move 2 -> 0', () => {
      const during = run([
        { type: 'drag-start', key: 'C' },
        { type: 'drag-over', key: 'A', edge: 'before' },
      ]);
      expect(during.state.drag).toEqual({ key: 'C', overKey: 'A', edge: 'before' });
      expect(during.commits).toEqual([]);

      const done = run([
        { type: 'drag-start', key: 'C' },
        { type: 'drag-over', key: 'A', edge: 'before' },
        { type: 'drag-drop' },
        { type: 'drag-end' },
      ]);
      expect(done.state.drag).toBeNull();
      expect(done.commits).toEqual([{ from: 2, to: 0 }]);
      expect(done.state.announcement).toBe('Dropped C at position 1 of 3');
    });

    it('computes the insert position from the drop-line edge', () => {
      const down = run([
        { type: 'drag-start', key: 'A' },
        { type: 'drag-over', key: 'C', edge: 'after' },
        { type: 'drag-drop' },
      ]);
      expect(down.commits).toEqual([{ from: 0, to: 2 }]);
      const middle = run([
        { type: 'drag-start', key: 'A' },
        { type: 'drag-over', key: 'C', edge: 'before' },
        { type: 'drag-drop' },
      ]);
      expect(middle.commits).toEqual([{ from: 0, to: 1 }]);
    });

    it('cancels when the drag ends outside the list or at the original position', () => {
      expect(run([{ type: 'drag-start', key: 'B' }, { type: 'drag-over', key: 'A', edge: 'before' }, { type: 'drag-end' }]).commits).toEqual([]);
      expect(run([{ type: 'drag-start', key: 'B' }, { type: 'drag-over', key: 'A', edge: 'after' }, { type: 'drag-drop' }]).commits).toEqual([]);
    });

    it('cannot drag while reordering is disabled', () => {
      expect(run([{ type: 'drag-start', key: 'A' }], { ...ctx, disabled: true }).state.drag).toBeNull();
    });
  });

  it('cancels the lift without a move when the order changes elsewhere', () => {
    const { state, commits } = run([
      { type: 'grip-click', key: 'C' },
      { type: 'step', direction: 'up' },
      { type: 'external-change' },
    ]);
    expect(state.lift).toBeNull();
    expect(commits).toEqual([]);
    expect(state.announcement).toBe('Order changed elsewhere. Lift cancelled.');
  });
});
