import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { AllConfigRow } from './AllConfigRow';

const meta = {
  title: 'Molecules/AllConfigRow',
  component: AllConfigRow,
  tags: ['autodocs'],
  args: {
    id: 'config-prod-console',
    position: 1,
    name: 'Prod Console Guard',
    pattern: 'app.prod.example.com',
    status: 'applied',
    onClick: fn(),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof AllConfigRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Applied: Story = {};

export const Shadowed: Story = {
  args: {
    id: 'config-all-prod',
    position: 2,
    name: 'All Prod',
    pattern: 'prod.example.com',
    status: 'shadowed',
    hiddenBy: { position: 1, name: 'Prod Console Guard' },
  },
};

export const NoMatch: Story = {
  args: { id: 'config-staging', position: 3, name: 'Staging', pattern: 'app.staging.example.com', status: 'no-match' },
};

export const Disabled: Story = {
  args: { id: 'config-old-prod', position: 4, name: 'Old prod rule', status: 'disabled' },
};
