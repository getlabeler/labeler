import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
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
    onImportExportClick: fn(),
    onPasteConfigClick: fn(),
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

export const WithoutMoreMenu: Story = {
  args: {
    onImportExportClick: undefined,
  },
};

/** The `⋮` button is highlighted while the Import / Export View shows. */
export const OnImportExportView: Story = {
  args: {
    activeView: 'import-export',
  },
};

export const OpenImportExportFromMenu: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-header-menu'));
    await userEvent.click(canvas.getByTestId('menu-item-import-export'));
    await expect(args.onImportExportClick).toHaveBeenCalled();
  },
};
