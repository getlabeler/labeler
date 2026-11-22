import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ActionListItem } from './ActionListItem';

const meta: Meta<typeof ActionListItem> = {
  title: 'Molecules/ActionListItem',
  component: ActionListItem,
  tags: ['autodocs'],
  args: {
    index: 0,
    isFirst: true,
    isLast: false,
    onEdit: fn(),
    onDelete: fn(),
    onMoveUp: fn(),
    onMoveDown: fn(),
  },
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof ActionListItem>;

export const PageBorderAction: Story = {
  args: {
    action: {
      type: 'page_border',
      color: '#D32F2F',
      width: '4px',
      style: 'solid',
      pulse: true,
      pulseDuration: 3,
    },
    index: 0,
    isFirst: true,
    isLast: false,
  },
};

export const BannerAction: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#D32F2F',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    index: 1,
    isFirst: false,
    isLast: false,
  },
};

export const TabTitleAction: Story = {
  args: {
    action: {
      type: 'tab_title',
      mode: 'prefix',
      text: '[PROD] ',
      color: '#06b6d4',
    },
    index: 2,
    isFirst: false,
    isLast: false,
  },
};

export const CornerBadgeAction: Story = {
  args: {
    action: {
      type: 'corner_badge',
      corner: 'top-right',
      text: 'LIVE DB',
      color: '#B71C1C',
    },
    index: 3,
    isFirst: false,
    isLast: true,
  },
};

export const ExpandedAction: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#D32F2F',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    index: 1,
    isFirst: false,
    isLast: false,
    isExpanded: true,
    children: (
      <div style={{ padding: '8px' }}>
        <div style={{ fontWeight: 600, marginBottom: '8px' }}>Edit Action #2: Top Banner</div>
        <p style={{ margin: 0, fontSize: '13px', color: '#6b7280' }}>
          Expanded inline tile view for editing parameters and colors.
        </p>
      </div>
    ),
  },
};
