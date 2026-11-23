import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { PipelineStage } from './PipelineStage';

const meta = {
  title: 'Molecules/PipelineStage',
  component: PipelineStage,
  tags: ['autodocs'],
  args: {
    title: 'Stage 2: Extractions',
    badge: '0 Configured',
    testId: 'section-story-stage',
    addLabel: 'Add extraction',
    addTestId: 'btn-add-story',
    onAdd: fn(),
    children: <p className="stage-desc">No variables extracted.</p>,
  },
} satisfies Meta<typeof PipelineStage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAddButton: Story = {};

export const WithoutAddButton: Story = {
  args: {
    title: 'Stage 1: Target',
    badge: 'Domain (Exact)',
    badgeTone: 'blue',
    addLabel: undefined,
    onAdd: undefined,
    children: <p className="stage-desc">The target fields go here.</p>,
  },
};

export const AddDisabled: Story = { args: { addDisabled: true } };

export const LongTitle: Story = {
  args: {
    title: 'Stage 3: Transformations with a very long title that must wrap in a narrow side panel',
    badge: '12 Configured',
  },
};

export const ClickAdd: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add extraction' }));
    await expect(args.onAdd).toHaveBeenCalledTimes(1);
  },
};
