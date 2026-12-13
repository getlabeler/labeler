import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import {
  Base64DecodeNote,
  CoalesceForm,
  LookupForm,
  RegexReplaceForm,
  ReplaceForm,
  SliceForm,
  SplitTakeForm,
  TruncateForm,
  UrlDecodeForm,
} from './TransformationParameterForms';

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

export const UrlDecode: Story = {
  args: { step: { id: 's8', operation: 'url-decode', sourceVariable: 'PARAM' } },
  render: (args) => <UrlDecodeForm {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('checkbox-transformation-plus-as-space-s8'));
    await expect(args.onChange).toHaveBeenCalledWith({ id: 's8', operation: 'url-decode', sourceVariable: 'PARAM', plusAsSpace: true });
  },
};

export const UrlDecodeUncheck: Story = {
  args: { step: { id: 's9', operation: 'url-decode', sourceVariable: 'PARAM', plusAsSpace: true } },
  render: (args) => <UrlDecodeForm {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('checkbox-transformation-plus-as-space-s9'));
    // Unchecking removes the parameter, so the engine default (false) applies.
    await expect(args.onChange).toHaveBeenCalledWith({ id: 's9', operation: 'url-decode', sourceVariable: 'PARAM' });
  },
};

export const Base64Decode: Story = {
  args: { step: { id: 's10', operation: 'base64-decode', sourceVariable: 'JWT_PAYLOAD' } },
  render: (args) => <Base64DecodeNote {...args} />,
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

/** The Tab Context is ready and the step input is "123": a click adds it as a key and focuses its label. */
export const LookupAddCurrentValue: Story = {
  args: {
    step: { id: 's7', operation: 'lookup', sourceVariable: 'X_ID', targetVariable: 'HANDLE', map: { '999': '@other' } },
    currentInput: '123',
  },
  render: (args) => <LookupForm {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId('btn-add-current-to-lookup-s7');
    await expect(button).toHaveAttribute('data-state', 'add');
    await expect(button).toHaveTextContent('Add current value (123)');
    await userEvent.click(button);
    await expect(canvas.getByTestId('input-lookup-key-s7-1')).toHaveValue('123');
    await expect(canvas.getByTestId('input-lookup-value-s7-1')).toHaveFocus();
    await expect(button).toHaveAttribute('data-state', 'exists');
    await expect(args.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ map: { '999': '@other', '123': '' } })
    );
  },
};

/** The step input is already a key (case-insensitive): a click focuses that row and adds nothing. */
export const LookupCurrentValueExists: Story = {
  args: {
    step: { id: 's8', operation: 'lookup', sourceVariable: 'ENV', map: { dev: 'DEV', prod: 'PROD' } },
    currentInput: 'Prod',
  },
  render: (args) => <LookupForm {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId('btn-add-current-to-lookup-s8');
    await expect(button).toHaveAttribute('data-state', 'exists');
    await expect(button).toHaveTextContent('Go to current value (Prod)');
    await userEvent.click(button);
    await expect(canvas.getByTestId('input-lookup-value-s8-1')).toHaveFocus();
    await expect(canvas.queryByTestId('lookup-row-s8-2')).toBeNull();
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

/** A long ID is shown in full and wraps. */
export const LookupLongCurrentValue: Story = {
  args: {
    step: { id: 's9', operation: 'lookup', sourceVariable: 'ACCOUNT', map: {} },
    currentInput: 'acct_1Nq8ZPLkdIwHu7ixAbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
  },
  render: (args) => <LookupForm {...args} />,
};

export const Coalesce: Story = {
  args: {
    step: {
      id: 's11',
      operation: 'coalesce',
      sourceVariable: 'SESSION_EMAIL',
      others: ['LOCAL_EMAIL'],
      targetVariable: 'EMAIL',
    },
    availableVariables: ['SESSION_EMAIL', 'LOCAL_EMAIL', 'FALLBACK_EMAIL'],
  },
  render: (args) => <CoalesceForm {...args} />,
};
