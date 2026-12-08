import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { AppliedConfigCard } from './AppliedConfigCard';

const meta = {
  title: 'Molecules/AppliedConfigCard',
  component: AppliedConfigCard,
  tags: ['autodocs'],
  args: {
    id: 'config-prod-console',
    position: 1,
    name: 'Prod Console Guard',
    pattern: 'app.prod.example.com',
    moreTriggers: 0,
    actions: [{ type: 'border' }],
    onClick: fn(),
    onShare: fn(),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof AppliedConfigCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleTrigger: Story = {};

export const MoreTriggers: Story = {
  args: { position: 3, moreTriggers: 2 },
};

export const SeveralActions: Story = {
  args: {
    actions: [{ type: 'border' }, { type: 'banner' }, { type: 'tab-title', isConditional: true }],
  },
};

export const NoActions: Story = {
  args: { actions: [] },
};
