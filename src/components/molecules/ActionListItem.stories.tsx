import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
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

export const DeleteWithAreYouSurePrompt: Story = {
  args: {
    action: {
      type: 'page_border',
      color: '#D32F2F',
      width: '4px',
      style: 'solid',
    },
    index: 0,
    isFirst: true,
    isLast: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // Find delete button with trash can icon
    const deleteBtn = canvas.getByTestId('btn-delete-action-0');
    await expect(deleteBtn).toBeVisible();

    // Click trash can delete button
    await userEvent.click(deleteBtn);

    // Verify "Are you sure?" pop-up appears in the DOM
    const body = within(canvasElement.ownerDocument.body);
    const dialog = body.getByTestId('dialog-confirm-delete-0');
    await expect(dialog).toBeVisible();
    await expect(body.getByText('Are you sure?')).toBeVisible();

    // Confirm the delete action in the pop-up
    const confirmBtn = body.getByTestId('btn-confirm-delete');
    await userEvent.click(confirmBtn);

    // Assert that the onDelete callback was executed with index 0
    await expect(args.onDelete).toHaveBeenCalledWith(0);
  },
};


export const DraggingState: Story = {
  args: {
    action: {
      type: 'page_border',
      color: '#D32F2F',
      width: '4px',
      style: 'solid',
    },
    index: 0,
    isFirst: true,
    isLast: false,
    isDragging: true,
  },
};

export const DragOverTargetState: Story = {
  args: {
    action: {
      type: 'tab_title',
      mode: 'prefix',
      text: '[PROD] ',
      color: '#06b6d4',
    },
    index: 1,
    isFirst: false,
    isLast: false,
    isDragOver: true,
  },
};
