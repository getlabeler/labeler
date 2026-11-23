import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { CurrentTabView } from './CurrentTabView';
import type { Configuration } from '../../schema';

const configurations = [
  {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    isActive: true,
    triggers: [
      { type: 'domain', pattern: 'app.prod.example.com', matchType: 'exact' },
      { type: 'domain', pattern: 'admin.prod.example.com', matchType: 'exact' },
    ],
    extractions: [],
    transformations: [],
    actions: [
      { type: 'page_border', color: 'red', width: '4px' },
      { type: 'banner', position: 'top', content: 'PROD' },
    ],
  },
  {
    id: 'config-staging',
    name: 'Staging',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'app.staging.example.com', matchType: 'exact' }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'page_border', color: 'orange', width: '4px' }],
  },
  {
    id: 'config-all-prod',
    name: 'All Prod',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'prod.example.com', matchType: 'subdomain' }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'banner', position: 'top', content: 'PROD' }],
  },
  {
    id: 'config-old-prod',
    name: 'Old prod rule',
    isActive: false,
    triggers: [{ type: 'domain', pattern: 'app.prod.example.com', matchType: 'exact' }],
    extractions: [],
    transformations: [],
    actions: [],
  },
] as unknown as Configuration[];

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
