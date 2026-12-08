import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ShareDialog } from './ShareDialog';

const meta = {
  title: 'Molecules/ShareDialog',
  component: ShareDialog,
  tags: ['autodocs'],
  args: {
    name: 'Production Console Guard',
    shareCode:
      'labeler1:jZFNa8MwDIb_ivG5CU7Tbmuu2w479LbbGEO11TZUsYMsdynif5_yMRhlh-1kS-J9pAc-Qe0wM4ZQnwG7k8dYKj8DQdsodqf-3V7xT9sOcHbZpl3b4HhtF2rLzvoT2bTi7SuwdShtRQ',
    onCopyCode: fn(),
    onCopyJson: fn(),
    onDownload: fn(),
    onClose: fn(),
  },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ShareDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const CopyFailed: Story = {
  args: { error: 'Could not copy. Select the code and copy it.' },
};

export const CopyInteraction: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('btn-copy-share-code')).toHaveFocus();
    await userEvent.click(canvas.getByTestId('btn-copy-share-code'));
    await expect(args.onCopyCode).toHaveBeenCalled();
  },
};
