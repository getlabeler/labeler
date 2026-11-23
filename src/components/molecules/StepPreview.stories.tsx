import type { Meta, StoryObj } from '@storybook/react';
import { StepPreview } from './StepPreview';

/** The three states of the live transformation debugger (fallbacks spec §1.4). */
const meta = {
  title: 'Molecules/StepPreview',
  component: StepPreview,
  tags: ['autodocs'],
  args: {
    stepId: 't1',
    trace: { id: 't1', target: 'ENV', value: 'PRODUCTION' },
  },
} satisfies Meta<typeof StepPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Defined: Story = {};

export const EmptyString: Story = {
  args: { trace: { id: 't1', target: 'TRIMMED', value: '' } },
};

export const ClearedInvalidBase64: Story = {
  args: { trace: { id: 't1', target: 'CLAIMS', value: undefined, reason: 'Invalid Base64: wrong padding' } },
};

export const ClearedInputUndefined: Story = {
  args: { trace: { id: 't1', target: 'ENV', value: undefined, reason: 'Input variable undefined' } },
};
