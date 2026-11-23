import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { PredicateInput } from './PredicateInput';

const meta = {
  title: 'Molecules/PredicateInput',
  component: PredicateInput,
  tags: ['autodocs'],
  args: {
    value: '',
    declaredVariables: ['ENV', 'ROLE'],
    onChange: fn(),
  },
  argTypes: {
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof PredicateInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyAlwaysRuns: Story = {};

export const Valid: Story = {
  args: { value: "$ENV == 'prod' and not defined $ROLE" },
};

export const SyntaxError: Story = {
  args: {
    value: "$ENV = 'prod'",
    error: 'Syntax error at character 6: Unexpected "=". Use == or !=.',
  },
};

export const UndeclaredVariable: Story = {
  args: {
    value: "$EVN != 'dev'",
    error: 'Undeclared variable: $EVN. Add an extraction or a transformation step that creates it.',
  },
};

export const NoVariablesYet: Story = {
  args: { declaredVariables: [] },
};

export const Typing: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByTestId('input-action-predicate'), 'x');
    await expect(args.onChange).toHaveBeenCalledWith('x');
  },
};
