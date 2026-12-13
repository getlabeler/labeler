import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { CurrentTabView } from './CurrentTabView';
import type { Configuration } from '../../schema';

const configurations = [
  {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    triggers: [
      { type: 'host', pattern: 'app.prod.example.com' },
      { type: 'host', pattern: 'admin.prod.example.com' },
    ],
    extractions: [],
    transformations: [],
    actions: [
      { id: 'a1', type: 'page-border', color: '#dc2626', width: 4 },
      { id: 'a2', type: 'banner', position: 'top', text: 'PROD' },
    ],
  },
  {
    id: 'config-staging',
    name: 'Staging',
    triggers: [{ type: 'host', pattern: 'app.staging.example.com' }],
    extractions: [],
    transformations: [],
    actions: [{ id: 'a3', type: 'page-border', color: '#ea580c', width: 4 }],
  },
  {
    id: 'config-all-prod',
    name: 'All Prod',
    triggers: [{ type: 'host', pattern: 'prod.example.com', includeSubdomains: true }],
    extractions: [],
    transformations: [],
    actions: [{ id: 'a4', type: 'banner', position: 'top', text: 'PROD' }],
  },
  {
    id: 'config-old-prod',
    name: 'Old prod rule',
    enabled: false,
    triggers: [{ type: 'host', pattern: 'app.prod.example.com' }],
    extractions: [],
    transformations: [],
    actions: [],
  },
] satisfies Configuration[];

const meta = {
  title: 'Organisms/CurrentTabView',
  component: CurrentTabView,
  tags: ['autodocs'],
  args: {
    configurations,
    url: 'https://app.prod.example.com/dashboard',
    onOpenConfiguration: fn(),
    onManageOrder: fn(),
    onAddConfiguration: fn(),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CurrentTabView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Applied plus one shadowed configuration (the warning is shown). */
export const AppliedAndShadowed: Story = {};

/** Applied, nothing shadowed: the warning is absent. */
export const AppliedNoShadowed: Story = {
  args: { url: 'https://app.staging.example.com/' },
};

/** No match: every row is No match or Disabled. */
export const NothingApplies: Story = {
  args: { url: 'https://unrelated.example.org/' },
};

export const NonWebPage: Story = {
  args: { url: 'chrome://extensions/' },
};

/** Empty: no stored configurations. */
export const NoConfigurations: Story = {
  args: { configurations: [] },
};
