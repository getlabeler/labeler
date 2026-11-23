import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { SidepanelHeader } from './SidepanelHeader';

const meta = {
  title: 'Molecules/SidepanelHeader',
  component: SidepanelHeader,
  tags: ['autodocs'],
  args: {
    title: 'Labeler',
    onHomeClick: fn(),
    onManageClick: fn(),
    onAddClick: fn(),
  },
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof SidepanelHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OnCurrentTabView: Story = {
  args: {
    activeView: 'current-tab',
  },
};

export const OnManageView: Story = {
  args: {
    activeView: 'manage',
  },
};

export const WithVersionBadge: Story = {
  args: {
    badge: 'v2.4',
  },
};
