import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ManagementView } from './ManagementView';
import type { Configuration } from '../../schema';

const configurations = [
  {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    triggers: [{ type: 'host', pattern: 'app.prod.example.com' }],
    extractions: [],
    transformations: [],
    actions: [{ id: 'a1', type: 'page-border', color: '#dc2626', width: 4 }],
  },
  {
    id: 'config-all-prod',
    name: 'All Prod',
    triggers: [{ type: 'host', pattern: 'prod.example.com', includeSubdomains: true }],
    extractions: [],
    transformations: [],
    actions: [{ id: 'a2', type: 'banner', position: 'top', text: 'PROD' }],
  },
  {
    id: 'config-staging',
    name: 'Staging',
    triggers: [{ type: 'host', pattern: 'app.staging.example.com' }],
    extractions: [],
    transformations: [],
    actions: [],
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
