import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { TransformationsList } from './TransformationsList';

const meta = {
  title: 'Organisms/TransformationsList',
  component: TransformationsList,
  tags: ['autodocs'],
  args: {
    steps: [],
    extractionVariables: ['ENV', 'ROLE'],
    onChange: fn(),
  },
} satisfies Meta<typeof TransformationsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const TwoSteps: Story = {
  args: {
    steps: [
      { id: 't1', operation: 'trim', sourceVariable: 'ENV', targetVariable: 'ENV_CLEAN' },
      { id: 't2', operation: 'to-upper', sourceVariable: 'ENV_CLEAN' },
    ],
  },
};

export const WithErrors: Story = {
  args: {
    steps: [{ id: 't1', operation: 'to-upper', sourceVariable: 'GONE' }],
    errors: { t1: '$GONE does not exist at this position.' },
  },
};

export const AddStep: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-add-transformation'));
    await expect(args.onChange).toHaveBeenCalled();
  },
};
