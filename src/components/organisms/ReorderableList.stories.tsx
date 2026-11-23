import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ReorderableList, type ReorderableListProps } from './ReorderableList';
import { initialReorderState } from './reorderable-list-machine';

interface DemoRow {
  id: string;
  name: string;
  pattern: string;
}

const demoRows: DemoRow[] = [
  { id: 'config-prod', name: 'Production console', pattern: '*.prod.example.com' },
  { id: 'config-staging', name: 'Staging', pattern: '*.staging.example.com' },
  { id: 'config-local', name: 'Local dev', pattern: 'localhost:3000' },
];

const DemoList = (props: ReorderableListProps<DemoRow>) => <ReorderableList<DemoRow> {...props} />;

const meta = {
  title: 'Organisms/ReorderableList',
  component: DemoList,
  tags: ['autodocs'],
  args: {
    items: demoRows,
    entity: 'config',
    getKey: (row: DemoRow) => row.id,
    getLabel: (row: DemoRow) => row.name,
    renderRow: (row: DemoRow) => (
      <div
        style={{
          padding: '6px 10px',
          border: '1px solid var(--border-card)',
          borderRadius: 6,
          background: 'var(--bg-card)',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 12 }}>{row.name}</div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>{row.pattern}</div>
      </div>
    ),
    onReorder: fn(),
    onPreviewChange: fn(),
    ariaLabel: 'Configurations',
  },
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 360, paddingTop: 12 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DemoList>;

export default meta;
type Story = StoryObj<typeof meta>;

const keys = demoRows.map((row) => row.id);

/** Rows at rest: only the grip shows. Click a grip to lift, or drag it. */
export const AtRest: Story = {};

/** The middle row is lifted: both chevrons are enabled. */
export const Lifted: Story = {
  args: {
    initialState: {
      ...initialReorderState,
      lift: { key: 'config-staging', originKeys: keys, order: keys },
      announcement: 'Lifted Staging, position 2 of 3',
    },
  },
};

/** The first row is lifted: the up chevron is disabled. */
export const LiftedFirstRow: Story = {
  args: {
    initialState: {
      ...initialReorderState,
      lift: { key: 'config-prod', originKeys: keys, order: keys },
    },
  },
};

/** The last row is lifted: the down chevron is disabled. */
export const LiftedLastRow: Story = {
  args: {
    initialState: {
      ...initialReorderState,
      lift: { key: 'config-local', originKeys: keys, order: keys },
    },
  },
};

/** The last row is being dragged and is dimmed. */
export const Dragging: Story = {
  args: {
    initialState: {
      ...initialReorderState,
      drag: { key: 'config-local', overKey: null, edge: 'before' },
    },
  },
};

/** The dragged row is over the first row: a drop line shows above it. */
export const DragOver: Story = {
  args: {
    initialState: {
      ...initialReorderState,
      drag: { key: 'config-local', overKey: 'config-prod', edge: 'before' },
    },
  },
};

/** Reordering is disabled by the consumer: grips are disabled. */
export const Disabled: Story = {
  args: { disabled: true },
};
