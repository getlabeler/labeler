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
