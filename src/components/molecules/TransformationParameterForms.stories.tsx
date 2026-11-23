import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { LookupForm, RegexReplaceForm, ReplaceForm, SliceForm, SplitTakeForm, TruncateForm } from './TransformationParameterForms';

/** The parameter forms of the Stage 3 transformation editor, one story per operation. */
const meta = {
  title: 'Molecules/TransformationParameterForms',
  component: SplitTakeForm,
  tags: ['autodocs'],
  args: {
    step: { id: 's1', operation: 'split-take', sourceVariable: 'CLUSTER', delimiter: '-', side: 'right', count: 2 },
    onChange: fn(),
  },
} satisfies Meta<typeof SplitTakeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SplitTake: Story = {};

export const Slice: Story = {
  args: { step: { id: 's2', operation: 'slice', sourceVariable: 'SHA', start: 0, end: 7 } },
  render: (args) => <SliceForm {...args} />,
};

export const Truncate: Story = {
  args: { step: { id: 's3', operation: 'truncate', sourceVariable: 'TITLE', length: 15, suffix: '...' } },
  render: (args) => <TruncateForm {...args} />,
};

export const Replace: Story = {
  args: { step: { id: 's4', operation: 'replace-all', sourceVariable: 'SLUG', search: '_', replacement: '-' } },
  render: (args) => <ReplaceForm {...args} />,
};

export const RegexReplace: Story = {
  args: {
    step: { id: 's7', operation: 'regex-replace', sourceVariable: 'BRANCH', pattern: '^feature\\/([A-Z]+-\\d+).*', replacement: '[$1]', flags: 'i' },
  },
  render: (args) => <RegexReplaceForm {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByTestId('input-transformation-flags-s7'), 'g');
    await expect(args.onChange).toHaveBeenCalledWith(expect.objectContaining({ operation: 'regex-replace', flags: 'ig' }));
  },
};

export const Lookup: Story = {
  args: {
    step: {
      id: 's5',
      operation: 'lookup',
      sourceVariable: 'ENV_CODE',
      map: { dev: 'DEV', qa: 'QA', staging: 'STAGING' },
      default: 'PROD',
    },
  },
  render: (args) => <LookupForm {...args} />,
};

export const LookupDuplicateKey: Story = {
  args: { step: { id: 's6', operation: 'lookup', sourceVariable: 'ENV_CODE', map: { dev: 'DEV', qa: 'QA' } } },
  render: (args) => <LookupForm {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const second = canvas.getByTestId('input-lookup-key-s6-1');
    await userEvent.clear(second);
    await userEvent.type(second, 'dev');
    await expect(canvas.getByTestId('error-lookup-s6')).toBeInTheDocument();
  },
};
