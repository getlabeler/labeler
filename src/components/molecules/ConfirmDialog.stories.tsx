import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ConfirmDialog } from './ConfirmDialog';

const meta: Meta<typeof ConfirmDialog> = {
  title: 'Molecules/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  args: {
    isOpen: true,
    title: 'Delete Confirmation',
    message: 'Are you sure?',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    onConfirm: fn(),
    onCancel: fn(),
  },
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ConfirmDialog>;

export const Default: Story = {
  args: {
    isOpen: true,
    title: 'Delete Action',
    message: 'Are you sure?',
  },
};

export const DeleteConfiguration: Story = {
  args: {
    isOpen: true,
    title: 'Delete Configuration',
    message: 'Are you sure? This cannot be undone.',
    confirmLabel: 'Yes, Delete',
  },
};

export const ConfirmInteraction: Story = {
  args: {
    isOpen: true,
    title: 'Delete Item',
    message: 'Are you sure?',
  },
  play: async ({ canvasElement, args }) => {
    // Modal is rendered in document body or canvas
    const canvas = within(canvasElement.ownerDocument.body);
    const confirmBtn = canvas.getByTestId('btn-confirm-delete');
    await expect(confirmBtn).toBeVisible();
    await userEvent.click(confirmBtn);
    await expect(args.onConfirm).toHaveBeenCalled();
  },
};

export const CancelInteraction: Story = {
  args: {
    isOpen: true,
    title: 'Delete Item',
    message: 'Are you sure?',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    const cancelBtn = canvas.getByTestId('btn-cancel-delete');
    await expect(cancelBtn).toBeVisible();
    await userEvent.click(cancelBtn);
    await expect(args.onCancel).toHaveBeenCalled();
  },
};
