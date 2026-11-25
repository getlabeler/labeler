import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { DiagonalBannerOptions } from './DiagonalBannerOptions';
import { createActionDraft } from './action-draft';

const meta = {
  title: 'Organisms/DiagonalBannerOptions',
  component: DiagonalBannerOptions,
  tags: ['autodocs'],
  args: {
    draft: createActionDraft('diagonal_banner'),
    onDraftChange: fn(),
    onClearActionError: fn(),
  },
} satisfies Meta<typeof DiagonalBannerOptions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Defaults: Story = {};
export const Filled: Story = {
  args: {
    draft: {
      ...createActionDraft('diagonal_banner'),
      diagonalCorner: 'bottom-left',
      diagonalText: 'UAT',
      diagonalColor: '#1565c0',
      diagonalColorPicker: '#1565c0',
      diagonalAngle: '30',
      diagonalHeight: '40',
      diagonalDistance: '0',
    },
  },
};
