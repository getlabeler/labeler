import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { IconButton } from './IconButton';
import { GearWrenchIcon, PlusIcon, TrashIcon } from './Icons';

const meta = {
  title: 'Atoms/IconButton',
  component: IconButton,
  tags: ['autodocs'],
  args: {
    icon: <PlusIcon />,
    label: 'Add extraction',
    onClick: fn(),
    testId: 'btn-icon-story',
  },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Add: Story = { args: { variant: 'add' } };

export const Danger: Story = {
  args: { variant: 'danger', icon: <TrashIcon />, label: 'Remove extraction 1' },
};

export const Neutral: Story = {
  args: { variant: 'neutral', icon: <GearWrenchIcon />, label: 'Edit action' },
};

export const Disabled: Story = {
  args: { variant: 'add', disabled: true },
};

export const ClickCallsHandler: Story = {
  args: { variant: 'add' },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Add extraction' });
    await expect(button).toHaveAttribute('title', 'Add extraction');
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};
