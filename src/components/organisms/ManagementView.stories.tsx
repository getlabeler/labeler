import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ManagementView } from './ManagementView';
import type { Configuration } from '../../schema';

const configurations = [
  {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'app.prod.example.com', matchType: 'exact' }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'page_border', color: 'red', width: '4px' }],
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
    id: 'config-staging',
    name: 'Staging',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'app.staging.example.com', matchType: 'exact' }],
    extractions: [],
    transformations: [],
    actions: [],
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
  title: 'Organisms/ManagementView',
  component: ManagementView,
  tags: ['autodocs'],
  args: {
    configurations,
    url: 'https://app.prod.example.com/',
    searchQuery: '',
    onSearchChange: fn(),
    onAddConfiguration: fn(),
    onOpenConfiguration: fn(),
    onClone: fn(),
    onDelete: fn(),
    onToggleActive: fn(),
    onReorder: fn(),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ManagementView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Applied, Shadowed, No match and Disabled cards for the current page. */
export const AllStatuses: Story = {};

/** "All Prod" lifted and moved up: positions and status pills preview the new order; nothing is saved. */
export const LiftedPreview: Story = {
  args: {
    initialReorderState: {
      lift: {
        key: 'config-all-prod',
        originKeys: ['config-prod-console', 'config-all-prod', 'config-staging', 'config-old-prod'],
        order: ['config-all-prod', 'config-prod-console', 'config-staging', 'config-old-prod'],
      },
      drag: null,
      announcement: 'All Prod moved to position 1 of 4',
    },
  },
};

export const HighlightedFromManageOrder: Story = {
  args: { highlightId: 'config-all-prod' },
};

export const SearchDisablesReorder: Story = {
  args: { searchQuery: 'All' },
};

export const UnknownPage: Story = {
  args: { url: null },
};

export const Empty: Story = {
  args: { configurations: [] },
};
