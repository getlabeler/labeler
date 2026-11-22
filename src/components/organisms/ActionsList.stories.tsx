import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ActionsList } from './ActionsList';

const meta: Meta<typeof ActionsList> = {
  title: 'Organisms/ActionsList',
  component: ActionsList,
  tags: ['autodocs'],
  args: {
    onAddActionClick: fn(),
    onEditAction: fn(),
    onDeleteAction: fn(),
    onMoveUpAction: fn(),
    onMoveDownAction: fn(),
  },
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof ActionsList>;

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

export const InteractiveDragAndDropReorder: Story = {
  render: () => {
    const [actions, setActions] = React.useState([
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
        onMoveUpAction={(idx) => {
          if (idx <= 0) return;
          setActions((prev) => {
            const copy = [...prev];
            const temp = copy[idx - 1];
            copy[idx - 1] = copy[idx];
            copy[idx] = temp;
            return copy;
          });
        }}
        onMoveDownAction={(idx) => {
          if (idx >= actions.length - 1) return;
          setActions((prev) => {
            const copy = [...prev];
            const temp = copy[idx + 1];
            copy[idx + 1] = copy[idx];
            copy[idx] = temp;
            return copy;
          });
        }}
        onReorderActions={(src, tgt) => {
          setActions((prev) => {
            const copy = [...prev];
            const [moved] = copy.splice(src, 1);
            copy.splice(tgt, 0, moved);
            return copy;
          });
        }}
      />
    );
  },
};
