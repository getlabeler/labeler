import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { NotToggle } from './NotToggle';

const meta = {
  title: 'Atoms/NotToggle',
  component: NotToggle,
  tags: ['autodocs'],
  args: {
    onChange: fn(),
  },
  argTypes: {
    active: { control: 'boolean' },
    label: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof NotToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Inactive: Story = {
  args: {
    active: false,
    label: 'NOT',
  },
};

export const Active: Story = {
  args: {
    active: true,
    label: 'NOT',
  },
};

export const BracketStyle: Story = {
  args: {
    active: true,
    label: '[NOT]',
  },
};

export const ToggleInteraction: Story = {
  args: {
    active: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId('btn-not-toggle');
    await userEvent.click(button);
    await expect(args.onChange).toHaveBeenCalledWith(true);
  },
};
