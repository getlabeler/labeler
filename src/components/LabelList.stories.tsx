import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { LabelList } from './LabelList';

const meta = {
  title: 'Views/LabelList',
  component: LabelList,
  tags: ['autodocs'],
  args: {
    onEdit: fn(),
    onClone: fn(),
    onDelete: fn(),
    labels: [
      { id: '1', name: 'Production (Red Banner)' },
      { id: '2', name: 'Staging (Orange Banner)' },
      { id: '3', name: 'Development (Green Badge)' },
    ],
  },
} satisfies Meta<typeof LabelList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongEnvironmentNames: Story = {
  args: {
    labels: [
      { id: '1', name: 'us-east-1.production.analytics-cluster.internal-portal' },
      { id: '2', name: 'eu-west-1.staging.customer-tenant-override-portal' },
    ],
  },
};

export const EmptyList: Story = {
  args: {
    labels: [],
  },
};
