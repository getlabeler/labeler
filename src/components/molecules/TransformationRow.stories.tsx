import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { TransformationRow } from './TransformationRow';

const meta = {
  title: 'Molecules/TransformationRow',
  component: TransformationRow,
  tags: ['autodocs'],
  args: {
    index: 0,
    availableVariables: ['$ENV', '$CLUSTER', '$ROLE', '$TENANT'],
    onChange: fn(),
    onRemove: fn(),
  },
  argTypes: {
    index: { control: 'number' },
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof TransformationRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ToUpper: Story = {
  args: {
    index: 0,
    data: {
      sourceVariable: '$ENV',
      targetVariable: '$ENV_UPPER',
      operation: 'to-upper',
    },
  },
};

export const ToLower: Story = {
  args: {
    index: 1,
    data: {
      sourceVariable: '$ROLE',
      operation: 'to-lower',
    },
  },
};

export const Trim: Story = {
  args: {
    index: 2,
    data: {
      sourceVariable: '$TENANT',
      operation: 'trim',
    },
  },
};

export const SplitTake: Story = {
  args: {
    index: 3,
    data: {
      sourceVariable: '$CLUSTER',
      targetVariable: '$REGION',
      operation: 'split-take',
      splitDelimiter: '-',
      splitSide: 'left',
      splitTake: 2,
    },
  },
};

export const CustomJs: Story = {
  args: {
    index: 4,
    data: {
      sourceVariable: '$ENV',
      targetVariable: '$PREFIX',
      operation: 'custom-js',
      customJs: 'return value.split(".")[0];',
    },
  },
};

export const WithValidationError: Story = {
  args: {
    index: 0,
    data: {
      sourceVariable: '',
      operation: 'to-upper',
    },
    error: 'Input variable cannot be blank.',
  },
};

export const RemoveInteraction: Story = {
  args: {
    index: 0,
    data: {
      sourceVariable: '$ENV',
      operation: 'to-upper',
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const removeBtn = canvas.getByTestId('transformation-row-remove-0');
    await userEvent.click(removeBtn);
    await expect(args.onRemove).toHaveBeenCalled();
  },
};
