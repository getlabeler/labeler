import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { TransformationRow } from './TransformationRow';
import type { Transformation } from '../../schema/configuration';

const meta = {
  title: 'Molecules/TransformationRow',
  component: TransformationRow,
  tags: ['autodocs'],
  args: {
    position: 1,
    availableVariables: ['ENV', 'CLUSTER', 'ROLE', 'TENANT'],
    step: { id: 't1', operation: 'to-upper', sourceVariable: 'ENV' },
    onChange: fn(),
    onDelete: fn(),
  },
  argTypes: {
    position: { control: 'number' },
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof TransformationRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ToUpperInPlace: Story = {};

export const ToLowerWithTarget: Story = {
  args: {
    position: 2,
    step: { id: 't2', operation: 'to-lower', sourceVariable: 'ROLE', targetVariable: 'ROLE_LOWER' },
  },
};

export const Capitalize: Story = {
  args: { step: { id: 't3', operation: 'capitalize', sourceVariable: 'TENANT' } },
};

export const Trim: Story = {
  args: { step: { id: 't4', operation: 'trim', sourceVariable: 'CLUSTER' } },
};

/** An operation without an editor form (for example from an imported file) is read-only. */
export const NotEditableYet: Story = {
  args: {
    step: { id: 't5', operation: 'future-op', sourceVariable: 'CLUSTER' } as unknown as Transformation,
  },
};

export const SourceNotAvailable: Story = {
  args: {
    step: { id: 't6', operation: 'to-upper', sourceVariable: 'GONE' },
    error: '$GONE does not exist at this position.',
  },
};

export const InvalidTarget: Story = {
  args: {
    step: { id: 't7', operation: 'to-upper', sourceVariable: 'ENV', targetVariable: '1BAD' },
    error: 'The target name must start with a letter and use only letters, digits and _.',
  },
};

export const ChangeOperationDropsOldParameters: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByTestId('select-transformation-operation-t1'), 'trim');
    await expect(args.onChange).toHaveBeenCalledWith({ id: 't1', operation: 'trim', sourceVariable: 'ENV' });
  },
};

export const DeleteInteraction: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-delete-transformation-t1'));
    await expect(args.onDelete).toHaveBeenCalled();
  },
};
