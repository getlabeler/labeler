import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { Toast } from './Toast';

const meta = {
  title: 'Atoms/Toast',
  component: Toast,
  tags: ['autodocs'],
  args: {
    message: 'Imported 2 configurations',
    tone: 'success',
    testId: 'toast-import-success',
  },
  argTypes: {
    tone: { control: 'select', options: ['success', 'error'] },
  },
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div style={{ position: 'relative', height: 160 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Toast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ImportSuccess: Story = {};

export const ErrorTone: Story = {
  args: {
    tone: 'error',
    message: 'Could not save the configurations.',
    testId: 'toast-error',
  },
};

export const Dismissible: Story = {
  args: {
    onDismiss: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Dismiss message' }));
    await expect(args.onDismiss).toHaveBeenCalled();
  },
};
