import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { RuleTreeConditionRow } from './RuleTreeConditionRow';

const meta = {
  title: 'Molecules/RuleTreeConditionRow',
  component: RuleTreeConditionRow,
  tags: ['autodocs'],
  args: {
    availableVariables: ['$ROLE', '$ENV', '$DEBUG_MODE', '$CLUSTER', '$TENANT'],
    onChange: fn(),
    onRemove: fn(),
  },
  argTypes: {
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof RuleTreeConditionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Equality: Story = {
  args: {
    condition: {
      variable: '$ROLE',
      operator: '==',
      value: 'admin',
      isNot: false,
    },
  },
};

export const Inequality: Story = {
  args: {
    condition: {
      variable: '$ENV',
      operator: '!=',
      value: 'prod',
      isNot: false,
    },
  },
};

export const Contains: Story = {
  args: {
    condition: {
      variable: '$CLUSTER',
      operator: 'contains',
      value: 'us-east',
      isNot: false,
    },
  },
};

export const StartsWith: Story = {
  args: {
    condition: {
      variable: '$TENANT',
      operator: 'starts-with',
      value: 'acme_',
      isNot: false,
    },
  },
};

export const RegexPattern: Story = {
  args: {
    condition: {
      variable: '$ENV',
      operator: 'regex',
      value: '^(prod|staging)-.*',
      isNot: false,
    },
  },
};

export const InvertedNotActive: Story = {
  args: {
    condition: {
      variable: '$DEBUG_MODE',
      operator: '==',
      value: 'true',
      isNot: true,
    },
  },
};

export const WithValidationError: Story = {
  args: {
    condition: {
      variable: '$ROLE',
      operator: 'regex',
      value: '[unclosed-pattern',
      isNot: false,
    },
    error: 'Invalid regular expression pattern.',
  },
};

export const InteractiveToggleNot: Story = {
  args: {
    condition: {
      variable: '$ROLE',
      operator: '==',
      value: 'admin',
      isNot: false,
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const notBtn = canvas.getByTestId('tree-cond-row-not');
    await userEvent.click(notBtn);
    await expect(args.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ isNot: true })
    );
  },
};
