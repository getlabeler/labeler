import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { RuleTreeGroup } from './RuleTreeGroup';

const meta = {
  title: 'Organisms/RuleTreeGroup',
  component: RuleTreeGroup,
  tags: ['autodocs'],
  args: {
    onChange: fn(),
    availableVariables: ['$ROLE', '$ENV', '$DEBUG_MODE', '$CLUSTER', '$TENANT'],
  },
  argTypes: {
    depth: { control: 'number' },
    maxDepth: { control: 'number' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof RuleTreeGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RootDepth0Emerald: Story = {
  args: {
    depth: 0,
    maxDepth: 2,
    group: {
      id: 'root-1',
      operator: 'AND',
      isNot: false,
      evaluationResult: true,
      conditions: [
        {
          id: 'c1',
          variable: '$ROLE',
          operator: '==',
          value: 'admin',
          isNot: false,
        },
        {
          id: 'c2',
          variable: '$ENV',
          operator: '!=',
          value: 'guest',
          isNot: false,
        },
      ],
    },
  },
};

export const NestedDepth1Purple: Story = {
  args: {
    depth: 1,
    maxDepth: 2,
    group: {
      id: 'nested-1',
      operator: 'XOR',
      isNot: false,
      evaluationResult: false,
      conditions: [
        {
          id: 'c1',
          variable: '$ENV',
          operator: '==',
          value: 'staging',
          isNot: false,
        },
        {
          id: 'c2',
          variable: '$DEBUG_MODE',
          operator: '==',
          value: 'true',
          isNot: true,
        },
      ],
    },
  },
};

export const MaxDepth2BlueWithAddGroupDisabled: Story = {
  args: {
    depth: 2,
    maxDepth: 2,
    group: {
      id: 'nested-2',
      operator: 'OR',
      isNot: true,
      evaluationResult: true,
      conditions: [
        {
          id: 'c1',
          variable: '$CLUSTER',
          operator: 'contains',
          value: 'us-east',
          isNot: false,
        },
      ],
    },
  },
};

export const FullWireframeTreeExample: Story = {
  args: {
    depth: 0,
    maxDepth: 2,
    group: {
      id: 'root-tree',
      operator: 'AND',
      isNot: false,
      evaluationResult: true,
      conditions: [
        {
          id: 'cond-root-1',
          variable: '$ROLE',
          operator: '==',
          value: 'admin',
          isNot: false,
        },
      ],
      children: [
        {
          id: 'group-sub-1',
          operator: 'XOR',
          isNot: false,
          evaluationResult: true,
          conditions: [
            {
              id: 'cond-sub-1',
              variable: '$ENV',
              operator: '==',
              value: 'staging',
              isNot: false,
            },
            {
              id: 'cond-sub-2',
              variable: '$DEBUG_MODE',
              operator: '==',
              value: 'true',
              isNot: true,
            },
          ],
          children: [
            {
              id: 'group-sub-2',
              operator: 'OR',
              isNot: false,
              evaluationResult: true,
              conditions: [
                {
                  id: 'cond-deep-1',
                  variable: '$CLUSTER',
                  operator: 'contains',
                  value: 'prod',
                  isNot: false,
                },
              ],
            },
          ],
        },
      ],
    },
  },
};

export const AddConditionInteraction: Story = {
  args: {
    depth: 0,
    group: {
      id: 'interactive-root',
      operator: 'AND',
      isNot: false,
      conditions: [
        {
          id: 'c1',
          variable: '$ROLE',
          operator: '==',
          value: 'admin',
          isNot: false,
        },
      ],
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const addBtn = canvas.getByTestId('tree-group-add-condition-0');
    await userEvent.click(addBtn);
    await expect(args.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        conditions: expect.arrayContaining([
          expect.objectContaining({ variable: '$ROLE', value: 'admin' }),
          expect.objectContaining({ operator: '==' }),
        ]),
      })
    );
  },
};

export const ToggleGroupNotInteraction: Story = {
  args: {
    depth: 0,
    group: {
      id: 'not-toggle-root',
      operator: 'AND',
      isNot: false,
      conditions: [],
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const notBtn = canvas.getByTestId('tree-group-group-not-0');
    await userEvent.click(notBtn);
    await expect(args.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ isNot: true })
    );
  },
};
