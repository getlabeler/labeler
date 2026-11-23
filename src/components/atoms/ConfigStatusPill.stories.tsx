import type { Meta, StoryObj } from '@storybook/react';
import { ConfigStatusPill } from './ConfigStatusPill';

const meta = {
  title: 'Atoms/ConfigStatusPill',
  component: ConfigStatusPill,
  tags: ['autodocs'],
  args: { id: 'config-prod-console', status: 'applied' },
  parameters: { layout: 'centered' },
} satisfies Meta<typeof ConfigStatusPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Applied: Story = {};

export const Shadowed: Story = {
  args: { status: 'shadowed', hiddenBy: { position: 1, name: 'Prod Console Guard' } },
};

export const NoMatch: Story = {
  args: { status: 'no-match' },
};

export const Disabled: Story = {
  args: { status: 'disabled' },
};
