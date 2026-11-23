import { describe, it, expect, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReorderableList, type ReorderableListProps } from './ReorderableList';
import { initialReorderState, type ReorderState } from './reorderable-list-machine';

interface Row {
  id: string;
  name: string;
}

const rows: Row[] = [
  { id: 'A', name: 'A' },
  { id: 'B', name: 'B' },
  { id: 'C', name: 'C' },
];

function render(overrides: Partial<ReorderableListProps<Row>> = {}) {
  return renderToStaticMarkup(
    <ReorderableList<Row>
      items={rows}
      entity="item"
      getKey={(row) => row.id}
      getLabel={(row) => row.name}
      renderRow={(row) => <span className="row-body">{row.name}</span>}
      onReorder={mock()}
      {...overrides}
    />,
  );
}

const lifted = (key: string, order: string[] = ['A', 'B', 'C']): ReorderState => ({
  ...initialReorderState,
  lift: { key, originKeys: ['A', 'B', 'C'], order },
  announcement: `Lifted ${key}`,
});

/** Opening tag of the element with this test ID, or null. */
const tag = (html: string, id: string) => html.match(new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? null;
const attr = (openTag: string | null, name: string) => openTag?.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? null;
const rowOrder = (html: string) => [...html.matchAll(/<span class="row-body">([^<]*)<\/span>/g)].map((m) => m[1]);

describe('ReorderableList', () => {
  it('shows only the grip on rows at rest', () => {
    const html = render();
    for (const key of ['A', 'B', 'C']) {
      const grip = tag(html, `item-drag-handle-${key}`);
      expect(grip).toStartWith('<button');
      expect(attr(grip, 'aria-label')).toBe('Drag, or click to move with arrow keys');
      expect(attr(grip, 'title')).toBe('Drag, or click to move with arrow keys');
      expect(attr(grip, 'aria-pressed')).toBe('false');
      expect(tag(html, `btn-move-up-item-${key}`)).toBeNull();
      expect(tag(html, `btn-move-down-item-${key}`)).toBeNull();
    }
    expect(html).not.toContain('reorderable-hint');
    expect(attr(tag(html, 'item-reorder-status'), 'aria-live')).toBe('polite');
    expect(rowOrder(html)).toEqual(['A', 'B', 'C']);
  });

  it('shows a lifted row with chevrons, hint chip, aria-pressed and the preview order', () => {
    const html = render({ initialState: lifted('B', ['B', 'A', 'C']) });
    expect(rowOrder(html)).toEqual(['B', 'A', 'C']);
    expect(attr(tag(html, 'item-row-B'), 'class')).toContain('is-lifted');
    expect(attr(tag(html, 'item-row-A'), 'class')).not.toContain('is-lifted');
    expect(attr(tag(html, 'item-drag-handle-B'), 'aria-pressed')).toBe('true');
    expect(html).toContain('↑↓ move · Enter drop · Esc cancel');
    // B is shown first, so up is disabled and down is enabled.
    expect(tag(html, 'btn-move-up-item-B')).toContain('disabled');
    expect(tag(html, 'btn-move-down-item-B')).not.toContain('disabled');
    expect(tag(html, 'btn-move-up-item-A')).toBeNull();
    expect(html).toContain('Lifted B');
  });

  it('disables the down chevron on the last row', () => {
    const html = render({ initialState: lifted('C') });
    expect(tag(html, 'btn-move-down-item-C')).toContain('disabled');
    expect(tag(html, 'btn-move-up-item-C')).not.toContain('disabled');
  });

  it('disables both chevrons in a one-row list', () => {
    const html = render({
      items: [rows[0]],
      initialState: { ...initialReorderState, lift: { key: 'A', originKeys: ['A'], order: ['A'] } },
    });
    expect(tag(html, 'btn-move-up-item-A')).toContain('disabled');
    expect(tag(html, 'btn-move-down-item-A')).toContain('disabled');
  });

  it('shows the dragging row and a drop line on the row under the pointer', () => {
    const html = render({
      initialState: { ...initialReorderState, drag: { key: 'C', overKey: 'A', edge: 'before' } },
    });
    expect(attr(tag(html, 'item-row-C'), 'class')).toContain('is-dragging');
    expect(attr(tag(html, 'item-row-A'), 'class')).toContain('is-drag-over');
    expect(attr(tag(html, 'item-drop-line'), 'class')).toContain('is-before');
    // The drop line is inside row A, before its grip.
    expect(html.indexOf('data-testid="item-drop-line"')).toBeLessThan(html.indexOf('item-drag-handle-A'));
  });

  it('only the grip is draggable; the row body is not', () => {
    const html = render();
    expect(attr(tag(html, 'item-drag-handle-A'), 'draggable')).toBe('true');
    expect(attr(tag(html, 'item-row-A'), 'draggable')).toBeNull();
  });

  it('disables every grip when reordering is disabled', () => {
    const html = render({ disabled: true });
    for (const key of ['A', 'B', 'C']) {
      const grip = tag(html, `item-drag-handle-${key}`);
      expect(grip).toContain('disabled');
      expect(attr(grip, 'draggable')).toBe('false');
    }
  });

  it('uses the consumer row test ID when given', () => {
    const html = render({ entity: 'config', getRowTestId: (row) => `config-card-${row.id}` });
    expect(tag(html, 'config-card-A')).toStartWith('<li');
    expect(tag(html, 'config-drag-handle-A')).not.toBeNull();
    expect(tag(html, 'config-reorder-status')).not.toBeNull();
  });
});
