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
] as unknown as Configuration[];

const meta = {
  title: 'Organisms/CurrentTabView',
  component: CurrentTabView,
  tags: ['autodocs'],
  args: {
    configurations,
    url: 'https://app.prod.example.com/dashboard',
    onOpenConfiguration: fn(),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CurrentTabView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Applied: Story = {};

export const AppliedSecondPosition: Story = {
  args: { url: 'https://app.staging.example.com/' },
};

export const NothingApplies: Story = {
  args: { url: 'https://unrelated.example.org/' },
};

export const NonWebPage: Story = {
  args: { url: 'chrome://extensions/' },
};

export const NoConfigurations: Story = {
  args: { configurations: [] },
};
