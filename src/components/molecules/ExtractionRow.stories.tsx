import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ExtractionRow } from './ExtractionRow';

const meta = {
  title: 'Molecules/ExtractionRow',
  component: ExtractionRow,
  tags: ['autodocs'],
  args: {
    index: 0,
    onChange: fn(),
    onRemove: fn(),
  },
  argTypes: {
    index: { control: 'number' },
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof ExtractionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DomainSource: Story = {
  args: {
    index: 0,
    data: {
      source: 'domain',
      subdomainLevel: 'subdomain1',
      targetVariable: '$ENV',
      defaultValue: 'production',
    },
  },
};

export const PathSource: Story = {
  args: {
    index: 1,
    data: {
      source: 'path',
      pathSegment: 1,
      targetVariable: '$SECTION',
      defaultValue: 'overview',
    },
  },
};

export const QuerySource: Story = {
  args: {
    index: 2,
    data: {
      source: 'query',
      queryKey: 'tenant',
      targetVariable: '$TENANT_ID',
      defaultValue: 'default',
    },
  },
};

export const HashSource: Story = {
  args: {
    index: 3,
    data: {
      source: 'hash',
      hashKey: 'tab',
      targetVariable: '$ACTIVE_TAB',
      defaultValue: 'settings',
    },
  },
};

export const WithValidationError: Story = {
  args: {
    index: 0,
    data: {
      source: 'query',
      queryKey: '',
      targetVariable: '',
      defaultValue: '',
    },
    error: 'Assign Variable cannot be blank.',
  },
};

export const RemoveInteraction: Story = {
  args: {
    index: 0,
    data: {
      source: 'domain',
      subdomainLevel: 'subdomain1',
      targetVariable: '$SUB',
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const removeBtn = canvas.getByTestId('extraction-row-remove-0');
    await userEvent.click(removeBtn);
    await expect(args.onRemove).toHaveBeenCalled();
  },
};
