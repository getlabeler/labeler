import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { Button } from './Button';
import { GearWrenchIcon, TrashIcon } from './atoms/Icons';

const meta: Meta<typeof Button> = {
  title: 'Atoms/Button',
  component: Button,
  tags: ['autodocs'],
  args: {
    onClick: fn(),
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['orange', 'tool', 'dashed', 'danger', 'icon'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const PrimaryOrangeCTA: Story = {
  args: {
    text: '+ Add Configuration',
    variant: 'orange',
  },
};

export const ToolButton: Story = {
  args: {
    text: '⚙ Manage',
    variant: 'tool',
  },
};

export const EditIconButton: Story = {
  args: {
    children: <GearWrenchIcon size={14} />,
    variant: 'icon',
    title: 'Edit (Gear with Wrench)',
    ariaLabel: 'Edit',
  },
};

export const DeleteIconButton: Story = {
  args: {
    children: <TrashIcon size={14} />,
    variant: 'icon',
    title: 'Delete (Trash Can)',
    ariaLabel: 'Delete',
    style: { color: 'var(--danger-color)' },
  },
};

export const DashedAddButton: Story = {
  args: {
    text: '+ Add Condition',
    variant: 'dashed',
  },
};

export const DangerButton: Story = {
  args: {
    text: '🗑️ Delete',
    variant: 'danger',
  },
};

export const ClickInteraction: Story = {
  args: {
    text: 'Click Me',
    variant: 'orange',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole('button', { name: /click me/i });
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalled();
  },
};
