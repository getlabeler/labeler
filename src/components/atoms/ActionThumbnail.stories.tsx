import type { Meta, StoryObj } from '@storybook/react';
import { ActionThumbnail } from './ActionThumbnail';

const meta = {
  title: 'Atoms/ActionThumbnail',
  component: ActionThumbnail,
  tags: ['autodocs'],
  args: { kind: 'page-border', color: '#dc2626' },
} satisfies Meta<typeof ActionThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageBorder: Story = {};
export const TopBanner: Story = { args: { kind: 'banner', color: '#dc2626', position: 'top' } };
export const BottomBanner: Story = { args: { kind: 'banner', color: '#2563eb', position: 'bottom' } };
export const TabTitle: Story = { args: { kind: 'browser-tab', color: '#06b6d4' } };
export const CornerBadgeTopRight: Story = { args: { kind: 'corner-badge', color: '#2e7d32', corner: 'top-right' } };
export const DiagonalBannerTopRight: Story = { args: { kind: 'diagonal-banner', color: '#dc2626', corner: 'top-right' } };

/** A diagonal banner in each corner, and at 0° and 90°. */
export const DiagonalBannerCorners: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <ActionThumbnail kind="diagonal-banner" color="#dc2626" corner="top-left" />
      <ActionThumbnail kind="diagonal-banner" color="#dc2626" corner="top-right" />
      <ActionThumbnail kind="diagonal-banner" color="#dc2626" corner="bottom-left" />
      <ActionThumbnail kind="diagonal-banner" color="#dc2626" corner="bottom-right" />
      <ActionThumbnail kind="diagonal-banner" color="#1565c0" corner="top-left" angle={0} />
      <ActionThumbnail kind="diagonal-banner" color="#1565c0" corner="bottom-right" angle={90} />
    </div>
  ),
};

/** Every corner, and a light color that needs the page outline to stay visible. */
export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <ActionThumbnail kind="page-border" color="#dc2626" />
      <ActionThumbnail kind="page-border" color="rgb(250, 250, 250)" />
      <ActionThumbnail kind="banner" color="#dc2626" />
      <ActionThumbnail kind="banner" color="#2563eb" position="bottom" />
      <ActionThumbnail kind="browser-tab" color="#06b6d4" />
      <ActionThumbnail kind="corner-badge" color="#2e7d32" corner="top-left" />
      <ActionThumbnail kind="corner-badge" color="#2e7d32" corner="top-right" />
      <ActionThumbnail kind="corner-badge" color="#2e7d32" corner="bottom-left" />
      <ActionThumbnail kind="corner-badge" color="#2e7d32" corner="bottom-right" />
    </div>
  ),
};
