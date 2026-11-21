import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { OperatorSelect } from './OperatorSelect';

const meta = {
  title: 'Atoms/OperatorSelect',
  component: OperatorSelect,
  tags: ['autodocs'],
  args: {
    onChange: fn(),
  },
  argTypes: {
    value: {
      control: 'select',
      options: ['AND', 'OR', 'XOR'],
    },
    disabled: { control: 'boolean' },
    showDescription: { control: 'boolean' },
  },
} satisfies Meta<typeof OperatorSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AndEmerald: Story = {
  args: {
    value: 'AND',
  },
};

export const OrPurple: Story = {
  args: {
    value: 'OR',
  },
};

export const XorIndigo: Story = {
  args: {
    value: 'XOR',
  },
};

export const WithDescriptions: Story = {
  args: {
    value: 'AND',
    showDescription: true,
  },
};

export const ChangeInteraction: Story = {
  args: {
    value: 'AND',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByTestId('tree-op-select');
    await userEvent.selectOptions(select, 'XOR');
    await expect(args.onChange).toHaveBeenCalledWith('XOR');
  },
};
