import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ActionsList } from './ActionsList';
import { initialReorderState, moveItem, type ReorderState } from './reorderable-list-machine';
import type { Action } from '../../schema/configuration';
import { isEnabled } from '../../schema/values';
import { newActionId, withEnabledState } from './action-draft';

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
        id: 'act-border',
        type: 'page-border',
        color: '#D32F2F',
        width: 4,
        style: 'solid',
        pulse: true,
        pulseDuration: 3,
      },
      {
        id: 'act-banner',
        type: 'banner',
        position: 'top',
        color: '#D32F2F',
        textColor: '#FFFFFF',
        text: 'CRITICAL: PRODUCTION DATABASE ACCESS',
      },
      {
        id: 'act-tab',
        type: 'browser-tab',
        mode: 'prefix',
        text: '[PROD] ',
        color: '#06b6d4',
      },
      {
        id: 'act-badge',
        type: 'corner-badge',
        corner: 'top-right',
        text: 'LIVE DB',
        color: '#2e7d32',
      },
    ],
  },
};

export const SingleAction: Story = {
  args: {
    actions: [
      {
        id: 'act-border',
        type: 'page-border',
        color: '#dc2626',
        width: 4,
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
        id: 'act-border',
        type: 'page-border',
        color: '#D32F2F',
        width: 4,
        style: 'solid',
      },
      {
        id: 'act-banner',
        type: 'banner',
        position: 'top',
        color: '#D32F2F',
        textColor: '#FFFFFF',
        text: 'CRITICAL: PRODUCTION DATABASE ACCESS',
      },
      {
        id: 'act-tab',
        type: 'browser-tab',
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
      id: 'act-1',
      type: 'page-border',
      color: '#D32F2F',
      width: 4,
      style: 'solid',
    },
    {
      id: 'act-2',
      type: 'banner',
      position: 'top',
      color: '#2563EB',
      textColor: '#FFFFFF',
      text: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    {
      id: 'act-3',
      type: 'browser-tab',
      mode: 'prefix',
      text: '[PROD] ',
      color: '#06b6d4',
    },
    {
      id: 'act-4',
      type: 'corner-badge',
      corner: 'top-right',
      text: 'LIVE DB',
      color: '#2e7d32',
    },
  ]);

  return (
    <ActionsList
      actions={actions}
      onAddActionClick={fn()}
      onEditAction={fn()}
      onDeleteAction={(idx) => setActions((prev) => prev.filter((_, i) => i !== idx))}
      onCloneAction={(idx) =>
        setActions((prev) => [...prev.slice(0, idx + 1), { ...prev[idx], id: newActionId() }, ...prev.slice(idx + 1)])
      }
      onToggleActionActive={(idx) =>
        setActions((prev) => prev.map((a, i) => (i === idx ? withEnabledState(a, !isEnabled(a)) : a)))
      }
      onReorderActions={(from, to) => setActions((prev) => moveItem(prev, from, to))}
    />
  );
}

export const InteractiveReorder: Story = {
  render: () => <InteractiveReorderDemo />,
};

/** The second action is switched off (`enabled: false`). */
export const WithDisabledAction: Story = {
  args: {
    actions: [
      { id: 'act-1', type: 'page-border', color: '#D32F2F', width: 4, style: 'solid' },
      { id: 'act-2', type: 'banner', position: 'top', color: '#2563EB', text: 'PRODUCTION', enabled: false },
    ],
  },
};

const threeActions: Action[] = [
  { id: 'act-1', type: 'page-border', color: '#D32F2F', width: 4, style: 'solid' },
  { id: 'act-2', type: 'banner', position: 'top', color: '#2563EB', text: 'PRODUCTION' },
  { id: 'act-3', type: 'browser-tab', mode: 'prefix', text: '[PROD] ', color: '#06b6d4' },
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
