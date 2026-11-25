import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { HostAccessBanner } from './HostAccessBanner';

const meta = {
  title: 'Molecules/HostAccessBanner',
  component: HostAccessBanner,
  tags: ['autodocs'],
  args: {
    onGrantAccess: fn(),
  },
} satisfies Meta<typeof HostAccessBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const GrantAccess: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Grant access' }));
    await expect(args.onGrantAccess).toHaveBeenCalled();
  },
};
