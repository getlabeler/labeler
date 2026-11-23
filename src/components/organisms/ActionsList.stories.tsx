import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ActionsList } from './ActionsList';
import { initialReorderState, moveItem, type ReorderState } from './reorderable-list-machine';
import type { Action } from '../../schema/configuration';
import { withActiveState } from './action-draft';

const meta = {
  title: 'Organisms/ActionsList',
  component: ActionsList,
  tags: ['autodocs'],
  args: {
    actions: [],
    onAddActionClick: fn(),
    onEditAction: fn(),
    onDeleteAction: fn(),
    onCloneAction: fn(),
    onToggleActionActive: fn(),
    onReorderActions: fn(),
  },
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof ActionsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MultipleActions: Story = {
  args: {
    actions: [
      {
        type: 'page_border',
        color: '#D32F2F',
        width: '4px',
        style: 'solid',
        pulse: true,
        pulseDuration: 3,
      },
      {
        type: 'banner',
        position: 'top',
        color: '#D32F2F',
        textColor: '#FFFFFF',
        content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
      },
      {
        type: 'tab_title',
        mode: 'prefix',
        text: '[PROD] ',
        color: '#06b6d4',
      },
      {
        type: 'corner_badge',
        corner: 'top-right',
        text: 'LIVE DB',
        color: '#B71C1C',
      },
    ],
  },
};

export const SingleAction: Story = {
  args: {
    actions: [
      {
        type: 'page_border',
        color: 'red',
        width: '4px',
      },
    ],
  },
};

export const EmptyActions: Story = {
  args: {
    actions: [],
  },
};

export const EditingActionExpanded: Story = {
  args: {
    actions: [
      {
        type: 'page_border',
        color: '#D32F2F',
        width: '4px',
        style: 'solid',
      },
      {
        type: 'banner',
        position: 'top',
        color: '#D32F2F',
        textColor: '#FFFFFF',
        content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
      },
      {
        type: 'tab_title',
        mode: 'prefix',
        text: '[PROD] ',
        color: '#06b6d4',
      },
    ],
    editingIndex: 1,
    editorContent: (
      <div style={{ padding: '8px' }}>
        <div style={{ fontWeight: 600, marginBottom: '6px' }}>Edit Action #2: Top Banner</div>
        <div style={{ fontSize: '13px', color: '#4b5563', marginBottom: '8px' }}>
          Inline expanded tile editor for parameters, text, and styles.
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="btn-primary-orange" style={{ padding: '4px 10px', fontSize: '12px' }}>
            Save Action
          </button>
          <button type="button" className="btn-tool" style={{ padding: '4px 10px', fontSize: '12px' }}>
            Cancel
          </button>
        </div>
      </div>
    ),
  },
};

/** Stateful wrapper so the story can call hooks (a story `render` function is not a component). */
function InteractiveReorderDemo() {
  const [actions, setActions] = React.useState<Action[]>([
    {
      type: 'page_border' as const,
      color: '#D32F2F',
      width: '4px',
      style: 'solid',
    },
    {
      type: 'banner' as const,
      position: 'top' as const,
      color: '#2563EB',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    {
      type: 'tab_title' as const,
      mode: 'prefix' as const,
      text: '[PROD] ',
      color: '#06b6d4',
    },
    {
      type: 'corner_badge' as const,
      corner: 'top-right',
      text: 'LIVE DB',
      color: '#16A34A',
    },
  ]);

  return (
    <ActionsList
      actions={actions}
      onAddActionClick={fn()}
      onEditAction={fn()}
      onDeleteAction={(idx) => setActions((prev) => prev.filter((_, i) => i !== idx))}
      onCloneAction={(idx) => setActions((prev) => [...prev.slice(0, idx + 1), { ...prev[idx] }, ...prev.slice(idx + 1)])}
      onToggleActionActive={(idx) =>
        setActions((prev) => prev.map((a, i) => (i === idx ? withActiveState(a, a.isActive === false) : a)))
      }
      onReorderActions={(from, to) => setActions((prev) => moveItem(prev, from, to))}
    />
  );
}

export const InteractiveReorder: Story = {
  render: () => <InteractiveReorderDemo />,
};

/** The second action is switched off (`isActive: false`). */
export const WithDisabledAction: Story = {
  args: {
    actions: [
      { type: 'page_border' as const, color: '#D32F2F', width: '4px', style: 'solid' as const },
      { type: 'banner' as const, position: 'top' as const, color: '#2563EB', content: 'PRODUCTION', isActive: false },
    ],
  },
};

const threeActions = [
  { type: 'page_border' as const, color: '#D32F2F', width: '4px', style: 'solid' as const },
  { type: 'banner' as const, position: 'top' as const, color: '#2563EB', content: 'PRODUCTION' },
  { type: 'tab_title' as const, mode: 'prefix' as const, text: '[PROD] ', color: '#06b6d4' },
];

const liftedAt = (key: string, order = ['0', '1', '2']): ReorderState => ({
  ...initialReorderState,
  lift: { key, originKeys: ['0', '1', '2'], order },
  announcement: `Lifted Action #${Number(key) + 1}, position ${order.indexOf(key) + 1} of 3`,
});

/** Action #1 is lifted and moved down one step (not yet dropped). */
export const Lifted: Story = {
  args: { actions: threeActions, initialReorderState: liftedAt('0', ['1', '0', '2']) },
};

/** The lifted action is first: the up chevron is disabled. */
export const LiftedFirstRow: Story = {
  args: { actions: threeActions, initialReorderState: liftedAt('0') },
};

/** The lifted action is last: the down chevron is disabled. */
export const LiftedLastRow: Story = {
  args: { actions: threeActions, initialReorderState: liftedAt('2') },
};
