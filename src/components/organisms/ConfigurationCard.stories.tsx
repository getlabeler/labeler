import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ConfigurationCard } from './ConfigurationCard';

const meta: Meta<typeof ConfigurationCard> = {
  title: 'Organisms/ConfigurationCard',
  component: ConfigurationCard,
  tags: ['autodocs'],
  args: {
    id: 'config-001',
    name: 'Prod K8s Cluster Labeler',
    pattern: 'prefix: prod-us-east-cluster.internal.k8s.io',
    order: 1,
    isMatch: true,
    isWinning: true,
    isShadowed: false,
    onClick: fn(),
    actions: [
      { type: 'banner', isConditional: false, result: true },
      { type: 'border', isConditional: true, result: true },
      { type: 'ribbon', isConditional: true, result: false },
    ],
  },
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof ConfigurationCard>;

export const WinningActive: Story = {
  args: {
    order: 1,
    isMatch: true,
    isWinning: true,
    isShadowed: false,
  },
};

export const ShadowedByPrecedence: Story = {
  args: {
    id: 'config-002',
    name: 'General Internal K8s Catch-All',
    pattern: 'prefix: *.internal.k8s.io',
    order: 2,
    isMatch: true,
    isWinning: false,
    isShadowed: true,
    shadowedBy: 1,
    actions: [
      { type: 'banner', isConditional: false },
      { type: 'tab-title', isConditional: false },
    ],
  },
};

export const InactiveStored: Story = {
  args: {
    id: 'config-003',
    name: 'Staging Environment Banner',
    pattern: 'regex: ^staging-[a-z0-9]+\\.net',
    order: 3,
    isMatch: false,
    isWinning: false,
    isShadowed: false,
    actions: [
      { type: 'banner', isConditional: true, result: true },
      { type: 'ribbon', isConditional: false },
    ],
  },
};

export const NoActionsEmpty: Story = {
  args: {
    id: 'config-004',
    name: 'Draft URL Matcher',
    pattern: 'exact: https://localhost:3000',
    order: 4,
    isMatch: false,
    isWinning: false,
    isShadowed: false,
    actions: [],
  },
};
