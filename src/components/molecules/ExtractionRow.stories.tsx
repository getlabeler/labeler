import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ExtractionRow } from './ExtractionRow';

const meta = {
  title: 'Molecules/ExtractionRow',
  component: ExtractionRow,
  tags: ['autodocs'],
  args: {
    index: 0,
    onChange: fn(),
    onRemove: fn(),
  },
  argTypes: {
    index: { control: 'number' },
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof ExtractionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DomainSource: Story = {
  args: {
    index: 0,
    data: {
      source: 'domain',
      subdomainLevel: 'subdomain1',
      targetVariable: '$ENV',
      defaultValue: 'production',
    },
  },
};

export const DomainTLDExtraction: Story = {
  args: {
    index: 0,
    data: {
      type: 'domain',
      source: 'domain',
      sourceVariable: 'TLD',
      targetVariable: 'SITE_TLD',
    },
  },
};

export const DomainPrimaryExtraction: Story = {
  args: {
    index: 1,
    data: {
      type: 'domain',
      source: 'domain',
      sourceVariable: 'DOMAIN',
      targetVariable: 'COMPANY_DOMAIN',
    },
  },
};

export const DomainSubdomainNExtraction: Story = {
  args: {
    index: 2,
    data: {
      type: 'domain',
      source: 'domain',
      sourceVariable: 'SUBDOMAIN_N',
      subdomainIndex: 4,
      targetVariable: 'SHARD_ID',
      defaultValue: 'shard-0',
    },
  },
};

export const PathSource: Story = {
  args: {
    index: 1,
    data: {
      source: 'path',
      pathSegment: 1,
      targetVariable: '$SECTION',
      defaultValue: 'overview',
    },
  },
};

export const QuerySource: Story = {
  args: {
    index: 2,
    data: {
      source: 'query',
      queryKey: 'tenant',
      targetVariable: '$TENANT_ID',
      defaultValue: 'default',
    },
  },
};

export const HashSource: Story = {
  args: {
    index: 3,
    data: {
      source: 'hash',
      hashKey: 'tab',
      targetVariable: '$ACTIVE_TAB',
      defaultValue: 'settings',
    },
  },
};

export const WithValidationError: Story = {
  args: {
    index: 0,
    data: {
      source: 'query',
      queryKey: '',
      targetVariable: '',
      defaultValue: '',
    },
    error: 'Assign Variable cannot be blank.',
  },
};

export const RemoveInteraction: Story = {
  args: {
    index: 0,
    data: {
      source: 'domain',
      subdomainLevel: 'subdomain1',
      targetVariable: '$SUB',
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const removeBtn = canvas.getByTestId('extraction-row-remove-0');
    await userEvent.click(removeBtn);
    await expect(args.onRemove).toHaveBeenCalled();
  },
};

/** A stored extraction that the editor cannot edit (cookie, storage, URL regex) is read-only and kept on save. */
export const PreservedCookieExtraction: Story = {
  args: {
    index: 2,
    data: {
      source: 'domain',
      targetVariable: 'SESSION',
      preserved: { type: 'cookie', key: 'session', targetVariable: 'SESSION' },
    },
  },
};

export const LocalStorageSource: Story = {
  args: {
    data: {
      id: 'ext-local',
      source: 'localStorage',
      type: 'localStorage',
      storageKey: 'active_workspace',
      targetVariable: 'WS',
      defaultValue: 'none',
    },
  },
};

export const SessionStorageSource: Story = {
  args: {
    data: {
      id: 'ext-session',
      source: 'sessionStorage',
      type: 'sessionStorage',
      storageKey: 'active_role',
      targetVariable: 'ROLE',
    },
  },
};

export const StorageWithJsonPath: Story = {
  args: {
    data: {
      id: 'ext-json',
      source: 'localStorage',
      type: 'localStorage',
      storageKey: 'user_session',
      jsonPath: 'user.organization.tier',
      targetVariable: 'TIER',
      defaultValue: 'unknown',
    },
  },
};

export const StorageKeyRequired: Story = {
  args: {
    data: {
      id: 'ext-empty',
      source: 'localStorage',
      type: 'localStorage',
      storageKey: '',
      targetVariable: 'WS',
    },
    error: 'Storage key is required.',
  },
};
