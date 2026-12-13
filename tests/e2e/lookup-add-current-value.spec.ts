import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Add the current value to a lookup (specs/06-user-interface/tab-context/spec.md rule 11,
 * feature "Add the current value to a lookup") and the step input of rule 3
 * (scenario "A step reports its own input, not the final value").
 */

const STATE = `http://state.labeler.test:${BASE_PORT}`;
// The state mutator URL-decodes the query value ("u=123") and writes it with
// encodeURIComponent, so the cookie value is literally "u%3D123".
const TWID_PAGE = `${STATE}/?clear=1&cookie.twid=u%3D123`;

type LookupStep = {
  id: string;
  operation: 'lookup';
  sourceVariable: string;
  targetVariable?: string;
  map: Record<string, string>;
  caseSensitive?: boolean;
};

type StoredConfig = {
  id: string;
  transformations: Array<{ id: string; map?: Record<string, string> }>;
};

function handleConfiguration(
  map: Record<string, string> = {},
  overrides: { trigger?: string } = {},
): Record<string, unknown> {
  return {
    id: 'x-handle',
    name: 'X handle',
    enabled: true,
    triggers: [{ type: 'host', pattern: overrides.trigger ?? 'state.labeler.test' }],
    extractions: [
      { type: 'cookie', key: 'twid', capture: { pattern: '^u=(\\d+)$', group: 1 }, targetVariable: 'X_ID' },
    ],
    transformations: [
      { id: 'handle', operation: 'lookup', sourceVariable: 'X_ID', targetVariable: 'HANDLE', map } satisfies LookupStep,
    ],
    actions: [{ type: 'banner', position: 'top', text: 'Posting as {{$HANDLE}}' }],
  };
}

async function openEdit(panel: Page): Promise<void> {
  await panel.click('[data-testid="btn-header-manage"]');
  await panel.locator('[data-testid^="menu-trigger-"]').first().click();
  await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
  await expect(panel.getByTestId('view-add-config')).toBeVisible();
}

/** Opens the editor of action #1, unless the form already shows it. */
async function openFirstAction(panel: Page): Promise<void> {
  const menu = panel.getByTestId('btn-action-menu-0');
  const editor = panel.getByTestId('btn-save-action');
  await expect(menu.or(editor).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await panel.getByTestId('btn-edit-action-0').click();
  }
  await expect(editor).toBeVisible();
}

async function storedConfigs(panel: Page): Promise<StoredConfig[]> {
  return panel.evaluate(
    (key) =>
      new Promise<StoredConfig[]>((resolve) =>
        chrome.storage.local.get(key, (res) =>
          resolve(((res[key] as { configurations?: StoredConfig[] } | undefined)?.configurations) || []),
        ),
      ),
    LIBRARY_KEY,
  );
}

async function storedMap(panel: Page, stepId = 'handle'): Promise<Record<string, string> | undefined> {
  const configs = await storedConfigs(panel);
  return configs[0]?.transformations.find((t) => t.id === stepId)?.map;
}

/** Opens the state mutator in its own window and the side panel editor for the seeded configuration. */
async function openEditorOn(
  currentTab: { openWindow: (url: string) => Promise<{ page: Page; windowId: number }>; openSidePanel: (w?: number) => Promise<Page> },
  url: string,
): Promise<{ site: Page; panel: Page }> {
  const { page: site, windowId } = await currentTab.openWindow(url);
  await expect(site.getByTestId('seed-status')).toHaveText('applied', { timeout: 5000 });
  const panel = await currentTab.openSidePanel(windowId);
  await openEdit(panel);
  return { site, panel };
}

test.describe('Add the current value to a lookup', () => {
  test('the button shows the full current value in the mode "add"', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    const { panel } = await openEditorOn(currentTab, TWID_PAGE);

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveAttribute('data-state', 'add', { timeout: 5000 });
    await expect(button).toHaveText('Add current value (123)');
    await panel.close();
  });

  test('a click adds a row, focuses its value input and writes nothing before save', async ({
    currentTab,
    seedConfigurations,
  }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    const { panel } = await openEditorOn(currentTab, TWID_PAGE);

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveAttribute('data-state', 'add', { timeout: 5000 });
    await button.click();

    await expect(panel.getByTestId('lookup-row-handle-0')).toBeVisible();
    await expect(panel.getByTestId('lookup-row-handle-1')).toHaveCount(0);
    await expect(panel.getByTestId('input-lookup-key-handle-0')).toHaveValue('123');
    await expect(panel.getByTestId('input-lookup-value-handle-0')).toHaveValue('');
    await expect(panel.getByTestId('input-lookup-value-handle-0')).toBeFocused();
    await expect(button).toHaveAttribute('data-state', 'exists');
    await expect(button).toHaveText('Go to current value (123)');

    // No silent writes: the stored configuration still has an empty map.
    expect(await storedMap(panel)).toEqual({});

    // The refresh after the draft change keeps the step input (the map does not change it).
    await panel.waitForTimeout(800);
    await expect(button).toHaveAttribute('data-state', 'exists');
    await expect(button).toHaveText('Go to current value (123)');
    await panel.close();
  });

  test('the saved label shows on the page', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    const { site, panel } = await openEditorOn(currentTab, TWID_PAGE);

    // Without a map entry, the lookup keeps its input.
    await expect(site.getByTestId('indicator-banner-top')).toHaveText('Posting as 123');

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveAttribute('data-state', 'add', { timeout: 5000 });
    await button.click();
    await expect(panel.getByTestId('input-lookup-value-handle-0')).toBeFocused();
    await panel.keyboard.type('@BrandAccount');
    await expect(panel.getByTestId('input-lookup-value-handle-0')).toHaveValue('@BrandAccount');

    await panel.getByTestId('btn-save-config').click();
    await expect(panel.getByTestId('view-add-config')).toHaveCount(0);
    expect(await storedMap(panel)).toEqual({ '123': '@BrandAccount' });

    await site.reload();
    await expect(site.getByTestId('indicator-banner-top')).toHaveText('Posting as @BrandAccount');
    await panel.close();
  });

  test('a value that is already in the map focuses its row and adds none', async ({
    currentTab,
    seedConfigurations,
  }) => {
    // The spec uses "999" then "123", but a JSON object always orders integer-like keys
    // ascending, so the stored map would put "123" first. "100" keeps "123" as row 1.
    await seedConfigurations([handleConfiguration({ '100': '@other', '123': '@BrandAccount' })]);
    const { panel } = await openEditorOn(currentTab, TWID_PAGE);

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveAttribute('data-state', 'exists', { timeout: 5000 });
    await expect(button).toHaveText('Go to current value (123)');
    await button.click();

    await expect(panel.locator('[data-testid^="lookup-row-handle-"]')).toHaveCount(2);
    await expect(panel.getByTestId('input-lookup-key-handle-1')).toHaveValue('123');
    await expect(panel.getByTestId('input-lookup-value-handle-1')).toBeFocused();
    await expect(panel.getByTestId('input-lookup-value-handle-1')).toBeInViewport();
    await panel.close();
  });

  test('a key in a different case matches when keys are case-insensitive', async ({
    currentTab,
    seedConfigurations,
  }) => {
    const env = (caseSensitive?: boolean) => ({
      id: 'env-config',
      name: 'Env',
      enabled: true,
      triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
      extractions: [{ type: 'local-storage', key: 'env', targetVariable: 'ENV' }],
      transformations: [
        {
          id: 'env',
          operation: 'lookup',
          sourceVariable: 'ENV',
          targetVariable: 'ENV_NAME',
          map: { other: 'Other', prod: 'Production' },
          ...(caseSensitive ? { caseSensitive: true } : {}),
        } satisfies LookupStep,
      ],
      actions: [{ type: 'banner', position: 'top', text: '{{$ENV_NAME}}' }],
    });

    await seedConfigurations([env()]);
    const { panel } = await openEditorOn(currentTab, `${STATE}/?clear=1&local.env=Prod`);

    const button = panel.getByTestId('btn-add-current-to-lookup-env');
    await expect(button).toHaveAttribute('data-state', 'exists', { timeout: 5000 });
    await expect(button).toHaveText('Go to current value (Prod)');
    await button.click();
    await expect(panel.locator('[data-testid^="lookup-row-env-"]')).toHaveCount(2);
    await expect(panel.getByTestId('input-lookup-value-env-1')).toBeFocused();

    // With case-sensitive keys, "prod" does not match "Prod".
    await panel.getByTestId('checkbox-lookup-case-sensitive-env').check();
    await expect(button).toHaveAttribute('data-state', 'add');
    await expect(button).toHaveText('Add current value (Prod)');
    await panel.close();
  });

  test('cancel discards the added row', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    const { panel } = await openEditorOn(currentTab, TWID_PAGE);

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveAttribute('data-state', 'add', { timeout: 5000 });
    await button.click();
    await expect(panel.getByTestId('input-lookup-key-handle-0')).toHaveValue('123');

    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-add-config')).toHaveCount(0);
    expect(await storedMap(panel)).toEqual({});

    // Opening the form again shows the stored (empty) map.
    await openEdit(panel);
    await expect(panel.getByTestId('btn-add-current-to-lookup-handle')).toHaveAttribute('data-state', 'add', {
      timeout: 5000,
    });
    await expect(panel.locator('[data-testid^="lookup-row-handle-"]')).toHaveCount(0);
    await panel.close();
  });

  test('no button when the page has no cookie "twid"', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    const { panel } = await openEditorOn(currentTab, `${STATE}/?clear=1`);

    await expect(panel.getByTestId('lookup-table-handle')).toBeVisible();
    // Wait until the Tab Context has read the tab, then check.
    await openFirstAction(panel);
    await expect(panel.getByTestId('tab-context-status')).toHaveAttribute('data-state', 'ready', { timeout: 5000 });
    await expect(panel.getByTestId('btn-add-current-to-lookup-handle')).toHaveCount(0);
    await panel.close();
  });

  test('no button when the capture gives no value', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration()], { allowSemanticErrors: true });
    // Cookie value "u%3D" decodes to "u=", which the capture "^u=(\d+)$" does not match.
    const { panel } = await openEditorOn(currentTab, `${STATE}/?clear=1&cookie.twid=u%3D`);

    await expect(panel.getByTestId('lookup-table-handle')).toBeVisible();
    // Wait until the Tab Context has read the tab, then check.
    await openFirstAction(panel);
    await expect(panel.getByTestId('tab-context-status')).toHaveAttribute('data-state', 'ready', { timeout: 5000 });
    await expect(panel.getByTestId('btn-add-current-to-lookup-handle')).toHaveCount(0);
    await panel.close();
  });

  test('no button when the draft trigger does not match the tab', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([handleConfiguration({}, { trigger: 'other.labeler.test' })], {
      allowSemanticErrors: true,
    });
    const { panel } = await openEditorOn(currentTab, TWID_PAGE);

    await expect(panel.getByTestId('lookup-table-handle')).toBeVisible();
    // The Condition Workbench shows the Tab Context status: wait for "no-match".
    await openFirstAction(panel);
    await panel.click('[data-testid="btn-condition-only-when"]');
    await expect(panel.getByTestId('tab-context-status')).toHaveAttribute('data-state', 'no-match', {
      timeout: 5000,
    });
    await expect(panel.getByTestId('btn-add-current-to-lookup-handle')).toHaveCount(0);

    // Changing the draft trigger to match the tab brings the button back.
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');
    await expect(panel.getByTestId('btn-add-current-to-lookup-handle')).toHaveAttribute('data-state', 'add', {
      timeout: 5000,
    });
    await panel.close();
  });

  test('a step reports its own input, not the final value', async ({ currentTab, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'role',
        name: 'Role',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
        extractions: [{ type: 'query', key: 'role', targetVariable: 'ROLE' }],
        transformations: [
          { id: 't1', operation: 'lookup', sourceVariable: 'ROLE', map: { admin: 'Administrator' } } satisfies LookupStep,
        ],
        actions: [{ type: 'banner', position: 'top', text: 'Role {{$ROLE}}' }],
      },
    ]);
    const { panel } = await openEditorOn(currentTab, `${STATE}/?role=admin`);

    // The step input is "admin", which is in the map.
    const button = panel.getByTestId('btn-add-current-to-lookup-t1');
    await expect(button).toHaveAttribute('data-state', 'exists', { timeout: 5000 });
    await expect(button).toHaveText('Go to current value (admin)');

    // The final value of ROLE is "Administrator".
    await openFirstAction(panel);
    await expect(panel.getByTestId('preview-banner')).toHaveText('Role Administrator', { timeout: 5000 });
    await panel.close();
  });

  // Review finding 2: the last response belongs to the old source until the 300 ms refresh.
  test('after the source changes, the button never offers the value of the old source', async ({
    currentTab,
    seedConfigurations,
  }) => {
    const config = handleConfiguration();
    (config.extractions as unknown[]).push({ type: 'local-storage', key: 'env', targetVariable: 'ENV' });
    await seedConfigurations([config], { allowSemanticErrors: true });
    const { panel } = await openEditorOn(currentTab, `${TWID_PAGE}&local.env=staging`);

    const button = panel.getByTestId('btn-add-current-to-lookup-handle');
    await expect(button).toHaveText('Add current value (123)', { timeout: 5000 });

    await panel.getByTestId('select-transformation-source-handle').selectOption('ENV');
    // Read the DOM at once, inside the 300 ms debounce.
    const textNow = await panel.evaluate(
      () => document.querySelector('[data-testid="btn-add-current-to-lookup-handle"]')?.textContent ?? null,
    );
    expect(textNow ?? '').not.toContain('123');

    await expect(button).toHaveText('Add current value (staging)', { timeout: 5000 });
    await panel.close();
  });
});

