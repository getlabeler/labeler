import type { Meta, StoryObj } from '@storybook/react';
import { ActionThumbnail } from './ActionThumbnail';

const meta = {
  title: 'Atoms/ActionThumbnail',
  component: ActionThumbnail,
  tags: ['autodocs'],
  args: { kind: 'page_border', color: '#ef4444' },
} satisfies Meta<typeof ActionThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageBorder: Story = {};
export const TopBanner: Story = { args: { kind: 'banner', color: '#dc2626', position: 'top' } };
export const BottomBanner: Story = { args: { kind: 'banner', color: '#2563eb', position: 'bottom' } };
export const TabTitle: Story = { args: { kind: 'tab_title', color: '#06b6d4' } };
export const CornerBadgeTopRight: Story = { args: { kind: 'corner_badge', color: '#b71c1c', corner: 'top-right' } };

/** Every corner, and a light color that needs the page outline to stay visible. */
export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <ActionThumbnail kind="page_border" color="#ef4444" />
      <ActionThumbnail kind="page_border" color="rgb(250, 250, 250)" />
      <ActionThumbnail kind="banner" color="#dc2626" />
      <ActionThumbnail kind="banner" color="#2563eb" position="bottom" />
      <ActionThumbnail kind="tab_title" color="#06b6d4" />
      <ActionThumbnail kind="corner_badge" color="#b71c1c" corner="top-left" />
      <ActionThumbnail kind="corner_badge" color="#b71c1c" corner="top-right" />
      <ActionThumbnail kind="corner_badge" color="#b71c1c" corner="bottom-left" />
      <ActionThumbnail kind="corner_badge" color="#b71c1c" corner="bottom-right" />
    </div>
  ),
};
