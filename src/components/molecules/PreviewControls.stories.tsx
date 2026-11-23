import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { PreviewControls } from './PreviewControls';

const meta = {
  title: 'Molecules/PreviewControls',
  component: PreviewControls,
  tags: ['autodocs'],
  args: {
    source: 'tab',
    activeUrl: 'https://qa-west.example.com/?token=abc',
    sampleUrl: '',
    inputs: [
      { name: 'SUB', value: 'qa-west' },
      { name: 'TOKEN', value: 'abc' },
      { name: 'SESSION', value: undefined, reason: 'Not available in preview (cookie)' },
    ],
    onSourceChange: fn(),
    onSampleUrlChange: fn(),
  },
} satisfies Meta<typeof PreviewControls>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ActiveTab: Story = {};

export const SampleUrl: Story = {
  args: { source: 'sample', sampleUrl: 'http://10.0.0.5:3000/?token=abc' },
};

export const NotAWebPage: Story = {
  args: { activeUrl: 'chrome://extensions', inputs: [], error: 'Enter an http or https URL to preview.' },
};

export const SwitchToSample: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByTestId('select-preview-source'), 'sample');
    await expect(args.onSourceChange).toHaveBeenCalledWith('sample');
  },
};
