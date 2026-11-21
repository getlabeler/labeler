import type { Meta, StoryObj } from '@storybook/react';
import { StatusBadge } from './StatusBadge';

const meta = {
  title: 'Atoms/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['winning', 'shadowed', 'inactive', 'matched', 'skipped'],
    },
    label: { control: 'text' },
    order: { control: 'number' },
  },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WinningActive: Story = {
  args: {
    variant: 'winning',
    order: 1,
  },
};

export const Shadowed: Story = {
  args: {
    variant: 'shadowed',
  },
};

export const InactiveOrder: Story = {
  args: {
    variant: 'inactive',
    order: 3,
  },
};

export const MatchedTrue: Story = {
  args: {
    variant: 'matched',
  },
};

export const SkippedFalse: Story = {
  args: {
    variant: 'skipped',
  },
};

export const CustomLabel: Story = {
  args: {
    variant: 'winning',
    label: '● 1 Active Match',
  },
};
