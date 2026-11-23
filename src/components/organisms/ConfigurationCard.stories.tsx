import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ConfigurationCard } from './ConfigurationCard';

const meta = {
  title: 'Organisms/ConfigurationCard',
  component: ConfigurationCard,
  tags: ['autodocs'],
  args: {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    pattern: 'app.prod.example.com',
    order: 1,
    isActive: true,
    status: 'applied',
    actions: [
      { type: 'border', isConditional: false, result: true },
      { type: 'banner', isConditional: true, result: true },
    ],
    onClick: fn(),
    onEdit: fn(),
    onClone: fn(),
    onDelete: fn(),
    onToggleActive: fn(),
  },
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof ConfigurationCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Applied: Story = {};

export const Shadowed: Story = {
  args: {
    id: 'config-all-prod',
    name: 'All Prod',
    pattern: '*.prod.example.com',
    order: 2,
    status: 'shadowed',
    hiddenBy: { position: 1, name: 'Prod Console Guard' },
    actions: [{ type: 'tab-title', isConditional: false }],
  },
};

export const NoMatch: Story = {
  args: {
    id: 'config-staging',
    name: 'Staging',
    pattern: 'app.staging.example.com',
    order: 3,
    status: 'no-match',
  },
};

export const Disabled: Story = {
  args: {
    id: 'config-old-prod',
    name: 'Old prod rule',
    pattern: 'app.prod.example.com',
    order: 4,
    isActive: false,
    status: 'disabled',
  },
};

/** Arrival from a shadowed item's "Manage order" button. */
export const Highlighted: Story = {
  args: {
    ...Shadowed.args,
    isHighlighted: true,
  },
};

export const NoActions: Story = {
  args: {
    id: 'config-draft',
    name: 'Draft URL Matcher',
    pattern: 'localhost:3000',
    order: 5,
    status: 'no-match',
    actions: [],
  },
};

/** Hovering the edit icon opens Edit, Clone, Disable, Delete. Hover does not open the card. */
export const MenuOpensOnHover: Story = {
  decorators: [(Story) => <div style={{ minHeight: 200 }}><Story /></div>],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.hover(canvas.getByTestId('menu-trigger-config-prod-console'));
    const items = await canvas.findAllByRole('menuitem');
    await expect(items.map((item) => item.textContent)).toEqual(['Edit', 'Clone', 'Disable', 'Delete']);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
