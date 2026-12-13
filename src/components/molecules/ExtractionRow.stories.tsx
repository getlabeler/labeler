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
      domainLevel: 'SUBDOMAIN_1',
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
      domainLevel: 'TLD',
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
      domainLevel: 'DOMAIN',
      targetVariable: 'COMPANY_DOMAIN',
    },
  },
};

export const DomainSubdomainNExtraction: Story = {
  args: {
    index: 2,
    data: {
      type: 'subdomain',
      source: 'domain',
      domainLevel: 'SUBDOMAIN_N',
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
      domainLevel: 'SUBDOMAIN_1',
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

/** A stored extraction that the editor cannot edit (URL regex capture) is read-only and kept on save. */
export const PreservedUrlRegexExtraction: Story = {
  args: {
    index: 2,
    data: {
      source: 'domain',
      targetVariable: 'TENANT',
      preserved: { type: 'url', part: 'href', capture: { pattern: '/tenants/(\\w+)' }, targetVariable: 'TENANT' },
    },
  },
};

export const LocalStorageSource: Story = {
  args: {
    data: {
      id: 'ext-local',
      source: 'local-storage',
      type: 'local-storage',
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
      source: 'session-storage',
      type: 'session-storage',
      storageKey: 'active_role',
      targetVariable: 'ROLE',
    },
  },
};

export const StorageWithJsonPath: Story = {
  args: {
    data: {
      id: 'ext-json',
      source: 'local-storage',
      type: 'local-storage',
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
      source: 'local-storage',
      type: 'local-storage',
      storageKey: '',
      targetVariable: 'WS',
    },
    error: 'Storage key is required.',
  },
};

export const StorageWithPattern: Story = {
  args: {
    data: {
      id: 'ext-pattern',
      source: 'session-storage',
      type: 'session-storage',
      storageKey: 'active_role',
      pattern: '^role-(\\w+)$',
      targetVariable: 'ROLE',
      defaultValue: 'viewer',
    },
  },
};

/** Cookie source: only cookies that the page can read (HttpOnly cookies give the fallback value). */
export const CookieSource: Story = {
  args: {
    data: {
      id: 'ext-cookie',
      source: 'cookie',
      type: 'cookie',
      cookieName: 'session_role',
      targetVariable: 'ROLE',
      defaultValue: 'guest',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('extraction-row-source-0')).toHaveValue('cookie');
    await expect(canvas.getByTestId('extraction-row-cookieName-0')).toHaveValue('session_role');
    await expect(canvas.getByTestId('extraction-row-cookie-help-0')).toHaveTextContent('HttpOnly cookies cannot be read');
  },
};

/** A cloud console identity cookie: URL-encoded JSON, read with a JSON Path and an account ID Pattern. */
export const CookieWithJsonPathAndPattern: Story = {
  args: {
    data: {
      id: 'ext-account',
      source: 'cookie',
      type: 'cookie',
      cookieName: 'console-userInfo',
      jsonPath: 'arn',
      pattern: '^arn:aws[\\w-]*:[^:]*::(\\d{12}):',
      targetVariable: 'ACCOUNT_ID',
      defaultValue: 'unknown',
    },
  },
};

export const CookieNameRequired: Story = {
  args: {
    data: {
      id: 'ext-cookie-empty',
      source: 'cookie',
      type: 'cookie',
      cookieName: '',
      targetVariable: 'ROLE',
    },
    error: 'Cookie name is required.',
  },
};

export const CookieInvalidPattern: Story = {
  args: {
    data: {
      id: 'ext-cookie-bad-pattern',
      source: 'cookie',
      type: 'cookie',
      cookieName: 'session_role',
      pattern: '(?=admin)',
      targetVariable: 'ROLE',
    },
    error: 'Pattern is not a valid regular expression.',
  },
};

/** Meta Tag source: the content of a <meta> element in the page head (specs/02-extract/meta-tag). */
export const MetaTagSource: Story = {
  args: {
    data: {
      id: 'ext-meta',
      source: 'meta',
      type: 'meta',
      metaName: 'user-login',
      targetVariable: 'user_name',
      defaultValue: 'signed out',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('extraction-row-source-0')).toHaveValue('meta');
    await expect(canvas.getByTestId('extraction-row-metaName-0')).toHaveValue('user-login');
    await expect(canvas.getByTestId('extraction-row-metaAttribute-0')).toHaveValue('name');
    await expect(canvas.getByTestId('extraction-row-meta-help-0')).toHaveTextContent('page head');
    await expect(canvas.queryByTestId('extraction-row-jsonPath-0')).toBeNull();
    await expect(canvas.getByTestId('extraction-row-pattern-0')).toBeInTheDocument();
  },
};

/** A property meta element, such as an Open Graph tag. */
export const MetaTagProperty: Story = {
  args: {
    data: {
      id: 'ext-meta-property',
      source: 'meta',
      type: 'meta',
      metaName: 'og:site_name',
      attribute: 'property',
      targetVariable: 'SITE',
    },
  },
};

export const MetaNameRequired: Story = {
  args: {
    data: {
      id: 'ext-meta-empty',
      source: 'meta',
      type: 'meta',
      metaName: '',
      targetVariable: 'user_name',
    },
    error: 'Meta name is required.',
  },
};

/** The page's own title with a pattern (specs/02-extract/title/spec.md rule 12). */
export const PageTitleSource: Story = {
  args: {
    data: {
      id: 'ext-title',
      source: 'title',
      type: 'title',
      pattern: '– (.+?) – Google Cloud console$',
      targetVariable: 'PROJECT',
      defaultValue: 'unknown project',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('extraction-row-source-0')).toHaveValue('title');
    await expect(canvas.getByTestId('extraction-row-title-help-0')).toHaveTextContent("page's own title");
    await expect(canvas.getByTestId('extraction-row-pattern-0')).toHaveValue('– (.+?) – Google Cloud console$');
    await expect(canvas.getByTestId('extraction-row-pattern-help-0')).toBeInTheDocument();
    await expect(canvas.queryByTestId('extraction-row-jsonPath-0')).toBeNull();
    await expect(canvas.queryByTestId('extraction-row-metaName-0')).toBeNull();
    await expect(canvas.queryByTestId('extraction-row-metaAttribute-0')).toBeNull();
    await expect(canvas.queryByTestId('extraction-row-storageKey-0')).toBeNull();
    await expect(canvas.queryByTestId('extraction-row-cookieName-0')).toBeNull();
  },
};

/** An invalid pattern on a page title row shows under the Pattern field. */
export const PageTitleInvalidPattern: Story = {
  args: {
    data: {
      id: 'ext-title-bad',
      source: 'title',
      type: 'title',
      pattern: '(',
      targetVariable: 'PROJECT',
    },
    error: 'Pattern is not a valid regular expression.',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('extraction-row-pattern-0')).toHaveClass('is-invalid');
    await expect(canvas.getByTestId('extraction-row-targetVariable-0')).not.toHaveClass('is-invalid');
  },
};
