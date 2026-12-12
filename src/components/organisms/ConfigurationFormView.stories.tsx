import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ConfigurationFormView } from './ConfigurationFormView';
import type { Configuration } from '../../schema';

const meta = {
  title: 'Organisms/ConfigurationFormView',
  component: ConfigurationFormView,
  tags: ['autodocs'],
  args: {
    configuration: null,
    initialDomain: 'app.staging.example.com',
    currentTabUrl: 'https://app.staging.example.com/orders?env=qa',
    previewSource: 'tab',
    previewSampleUrl: '',
    onPreviewSourceChange: fn(),
    onPreviewSampleUrlChange: fn(),
    onSave: fn(),
    onCancel: fn(),
  },
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof ConfigurationFormView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Add New Configuration: the target is the current tab's host and the action editor is open. */
export const NewConfiguration: Story = {};

const multiAction = {
  id: 'config-prod',
  name: 'Prod Console Guard',
  triggers: [{ type: 'host', pattern: 'app.prod.example.com' }],
  extractions: [{ id: 'e1', type: 'query', key: 'env', targetVariable: 'ENV' }],
  transformations: [],
  actions: [
    { id: 'a1', type: 'page-border', color: '#D32F2F', width: 4, style: 'solid' },
    { id: 'a2', type: 'banner', position: 'top', color: '#D32F2F', text: 'PROD {{$ENV}}', predicate: "$ENV == 'prod'" },
  ],
} satisfies Configuration;

/** Edit Configuration with several actions: the action editor starts closed. */
export const EditMultipleActions: Story = {
  args: { configuration: multiAction },
};

/** Edit Configuration with one action: that action opens in the editor at once. */
export const EditSingleAction: Story = {
  args: { configuration: { ...multiAction, actions: [multiAction.actions[1]] } },
};

/** A regex target. */
export const RegexTarget: Story = {
  args: {
    configuration: {
      ...multiAction,
      triggers: [{ type: 'regex', pattern: '^.*\\.prod\\.example\\.com$', target: 'host' }],
    },
  },
};
