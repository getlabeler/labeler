import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { SidepanelHeader } from './SidepanelHeader';

const meta: Meta<typeof SidepanelHeader> = {
  title: 'Molecules/SidepanelHeader',
  component: SidepanelHeader,
  tags: ['autodocs'],
  args: {
    title: 'Labeler',
    onManageClick: fn(),
    onAddClick: fn(),
  },
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof SidepanelHeader>;

export const Default: Story = {};

export const WithVersionBadge: Story = {
  args: {
    badge: 'v2.4',
  },
};
