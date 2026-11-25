import type { Meta, StoryObj } from '@storybook/react';
import { DiagonalBannerPreview } from './DiagonalBannerPreview';

const meta = {
  title: 'Atoms/DiagonalBannerPreview',
  component: DiagonalBannerPreview,
  tags: ['autodocs'],
  args: {
    corner: 'top-right',
    angle: 45,
    distance: 48,
    height: 32,
    color: '#dc2626',
    textColor: '#ffffff',
    opacity: 1,
    font: 'sans-serif',
    textSize: 14,
    text: 'PROD',
  },
  decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof DiagonalBannerPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const TopLeft: Story = { args: { corner: 'top-left', text: 'DEV', color: '#2e7d32' } };
export const BottomLeft: Story = { args: { corner: 'bottom-left', text: 'UAT', color: '#1565c0' } };
export const BottomRight: Story = { args: { corner: 'bottom-right', text: 'QA', color: '#f57c00' } };
export const AngleZero: Story = { args: { angle: 0, distance: 0, height: 28 } };
export const AngleNinety: Story = { args: { angle: 90, distance: 0, height: 28 } };
export const Triangle: Story = { args: { distance: 0, height: 60, corner: 'bottom-left', text: 'UAT' } };
