import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ToggleSwitch } from './ToggleSwitch';

const meta = {
  title: 'Atoms/ToggleSwitch',
  component: ToggleSwitch,
  tags: ['autodocs'],
  args: {
    onChange: fn(),
  },
  argTypes: {
    isConditional: { control: 'boolean' },
    unconditionalLabel: { control: 'text' },
    conditionalLabel: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof ToggleSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AlwaysRunActive: Story = {
  args: {
    isConditional: false,
  },
};

export const ConditionalActive: Story = {
  args: {
    isConditional: true,
  },
};

export const Disabled: Story = {
  args: {
    isConditional: false,
    disabled: true,
  },
};

export const SwitchToConditionalInteraction: Story = {
  args: {
    isConditional: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const condBtn = canvas.getByTestId('exec-rule-segmented-conditional');
    await userEvent.click(condBtn);
    await expect(args.onChange).toHaveBeenCalledWith(true);
  },
};
