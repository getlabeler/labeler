import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ActionVariableTextField } from './ActionVariableTextField';

const meta = {
  title: 'Molecules/ActionVariableTextField',
  component: ActionVariableTextField,
  tags: ['autodocs'],
  args: {
    id: 'input-banner-text',
    label: 'Banner Text',
    required: true,
    value: 'ENV: ',
    placeholder: 'e.g. STAGING ENVIRONMENT',
    inputTestId: 'input-banner-text',
    declaredVariables: ['ENV', 'ROLE'],
    onChange: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: '340px', minHeight: '200px', padding: '16px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ActionVariableTextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithDeclaredVariables: Story = {};

export const NoDeclaredVariables: Story = {
  args: {
    declaredVariables: [],
    defaultTooltipOpen: true,
  },
};

export const TooltipOpenWithVariables: Story = {
  args: {
    defaultTooltipOpen: true,
  },
};

export const WithValidationError: Story = {
  args: {
    value: '',
    error: { message: 'Banner text is required', testId: 'error-banner-text' },
  },
};

export const ManyLongVariables: Story = {
  args: {
    value: 'Signed in as {{$PRIMARY_TENANT_SLUG}} in {{$CLOUD_REGION_NAME}} ({{$ENVIRONMENT_TIER}})',
    declaredVariables: [
      'ENVIRONMENT_TIER',
      'PRIMARY_TENANT_SLUG',
      'CLOUD_REGION_NAME',
      'AUTH_SESSION_ROLE',
      'CLUSTER_NAMESPACE',
    ],
  },
};

function InteractiveFieldDemo(args: React.ComponentProps<typeof ActionVariableTextField>) {
  const [val, setVal] = useState('[]');
  return (
    <ActionVariableTextField
      {...args}
      value={val}
      onChange={(next) => {
        setVal(next);
        args.onChange(next);
      }}
    />
  );
}

export const InteractiveInsert: Story = {
  render: (args) => <InteractiveFieldDemo {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('input-banner-text') as HTMLInputElement;
    input.focus();
    input.setSelectionRange(1, 1);
    await userEvent.click(canvas.getByTestId('btn-insert-action-variable-ENV'));
    await expect(input).toHaveValue('[{{$ENV}}]');
    await expect(input).toHaveFocus();
  },
};
