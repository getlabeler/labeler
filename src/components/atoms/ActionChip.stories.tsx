import type { Meta, StoryObj } from '@storybook/react';
import { ActionChip } from './ActionChip';

const meta = {
  title: 'Atoms/ActionChip',
  component: ActionChip,
  tags: ['autodocs'],
  argTypes: {
    type: {
      control: 'select',
      options: ['banner', 'border', 'corner-badge', 'diagonal-banner', 'tab-title'],
    },
    label: { control: 'text' },
    isConditional: { control: 'boolean' },
    result: { control: 'boolean' },
  },
} satisfies Meta<typeof ActionChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BannerBlue: Story = {
  args: {
    type: 'banner',
    label: 'Banner',
  },
};

export const BorderPurple: Story = {
  args: {
    type: 'border',
    label: 'Border',
  },
};

export const RibbonOrange: Story = {
  args: {
    type: 'corner-badge',
    label: 'Ribbon',
  },
};

export const TabTitleCyan: Story = {
  args: {
    type: 'tab-title',
    label: 'Tab Title',
  },
};

export const ConditionalExecuted: Story = {
  args: {
    type: 'banner',
    label: 'Prod Banner',
    isConditional: true,
    result: true,
  },
};

export const ConditionalSkipped: Story = {
  args: {
    type: 'border',
    label: 'Admin Border',
    isConditional: true,
    result: false,
  },
};
