import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { EllipsisMenu } from './EllipsisMenu';

const meta = {
  title: 'Primitives/EllipsisMenu',
  component: EllipsisMenu,
  tags: ['autodocs'],
  args: {
    testId: 'menu-trigger-example',
    options: [
      { label: 'Edit Rule', onClick: fn() },
      { label: 'Clone Configuration', onClick: fn() },
      { label: 'Delete', onClick: fn() },
    ],
  },
} satisfies Meta<typeof EllipsisMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OpenAndSelectOption: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByTestId('menu-trigger-example');
    await userEvent.click(trigger);

    const editOption = canvas.getByText('Edit Rule');
    await expect(editOption).toBeVisible();
    await userEvent.click(editOption);
    await expect(args.options[0].onClick).toHaveBeenCalled();
  },
};
