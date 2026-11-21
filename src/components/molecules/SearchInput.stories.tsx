import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { SearchInput } from './SearchInput';

const meta = {
  title: 'Molecules/SearchInput',
  component: SearchInput,
  tags: ['autodocs'],
  args: {
    onChange: fn(),
    onClear: fn(),
  },
  argTypes: {
    value: { control: 'text' },
    placeholder: { control: 'text' },
    showIcon: { control: 'boolean' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof SearchInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ListViewWithIcon: Story = {
  args: {
    value: '',
    placeholder: 'Search rules or domain...',
    showIcon: true,
  },
};

export const ManageViewWithoutIcon: Story = {
  args: {
    value: '',
    placeholder: 'Filter configurations by name or pattern...',
    showIcon: false,
  },
};

export const WithValueAndClearButton: Story = {
  args: {
    value: 'staging-auth',
    placeholder: 'Search rules or domain...',
    showIcon: true,
  },
};

export const ClearInteraction: Story = {
  args: {
    value: 'prod-cluster',
    showIcon: true,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const clearBtn = canvas.getByTestId('search-input-clear');
    await userEvent.click(clearBtn);
    await expect(args.onClear).toHaveBeenCalled();
  },
};

export const TypingInteraction: Story = {
  args: {
    value: '',
    showIcon: true,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('search-input');
    await userEvent.type(input, 'admin');
    await expect(args.onChange).toHaveBeenCalled();
  },
};
