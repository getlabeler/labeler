import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ExtractionsList } from './ExtractionsList';

const meta = {
  title: 'Organisms/ExtractionsList',
  component: ExtractionsList,
  tags: ['autodocs'],
  args: {
    extractions: [],
    onAdd: fn(),
    onChange: fn(),
    onRemove: fn(),
  },
} satisfies Meta<typeof ExtractionsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const TwoExtractions: Story = {
  args: {
    extractions: [
      { id: 'e1', source: 'domain', type: 'subdomain', domainLevel: 'SUBDOMAIN_1', targetVariable: 'ENV' },
      { id: 'e2', source: 'query', type: 'query', queryKey: 'tenant', targetVariable: 'TENANT' },
    ],
  },
};

export const ReadOnlyRow: Story = {
  args: {
    extractions: [
      {
        id: 'c1',
        source: 'domain',
        targetVariable: 'TENANT',
        preserved: { type: 'url', part: 'href', capture: { pattern: '/tenants/(\\w+)' }, targetVariable: 'TENANT' },
      },
    ],
  },
};

export const Disabled: Story = { args: { ...TwoExtractions.args, disabled: true } };

export const AddAndRemove: Story = {
  args: { ...TwoExtractions.args },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Add extraction' }));
    await expect(args.onAdd).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove extraction 2' }));
    await expect(args.onRemove).toHaveBeenCalledWith(1);
  },
};
