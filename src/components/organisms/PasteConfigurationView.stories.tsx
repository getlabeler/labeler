import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import type { Configuration } from '../../schema';
import { PasteConfigurationView } from './PasteConfigurationView';

const stored = [
  {
    id: 'cfg-prod',
    name: 'Production Console Guard',
    isActive: true,
    triggers: [{ type: 'domain', pattern: '*.prod.acme.example', matchType: 'exact' }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'page_border', color: '#dc2626', width: '4px' }],
  },
] as unknown as Configuration[];

const billing = {
  id: 'cfg-billing',
  name: 'Billing admin',
  isActive: true,
  triggers: [{ type: 'domain', pattern: 'billing.acme.example', matchType: 'exact' }],
  extractions: [{ id: 'x1', type: 'cookie', key: 'tenant', targetVariable: 'TENANT' }],
  transformations: [],
  actions: [
    { type: 'banner', text: 'BILLING · {{$TENANT}}', position: 'top' },
    { type: 'tab_title', text: '[{{$TENANT}}]' },
  ],
};

const meta = {
  title: 'Organisms/PasteConfigurationView',
  component: PasteConfigurationView,
  tags: ['autodocs'],
  args: {
    configurations: stored,
    storedItemCount: 1,
    url: 'https://billing.acme.example/invoices',
    onBack: fn(),
    onAdd: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ width: 380 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PasteConfigurationView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const ReviewReadsPageData: Story = {
  args: { initialText: JSON.stringify(billing, null, 2), reviewOnOpen: true },
};

export const SameId: Story = {
  args: { initialText: JSON.stringify(stored[0]), reviewOnOpen: true, url: 'https://app.prod.acme.example/' },
};

export const ErrorMany: Story = {
  args: { initialText: JSON.stringify([billing, stored[0]]), reviewOnOpen: true },
};

export const AddInteraction: Story = {
  args: { initialText: JSON.stringify(billing), reviewOnOpen: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const add = await canvas.findByTestId('btn-add-pasted');
    await expect(add).toHaveTextContent('Add as #2');
    await expect(canvas.getByTestId('toggle-paste-enable')).not.toBeChecked();
    await userEvent.click(add);
    await expect(args.onAdd).toHaveBeenCalledWith(expect.objectContaining({ name: 'Billing admin' }), false);
  },
};
