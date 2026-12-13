import fs from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY, SCHEMA_VERSION, type CurrentTabHarness } from './fixtures/extension';

/**
 * Share one configuration (specs/05-configuration/share-configuration/spec.md).
 * Share writes one configuration as a share code, JSON or a file; Paste adds one
 * configuration at the end with a new id, after a review.
 */

const PROD_URL = `http://app.labeler.test:${BASE_PORT}/orders`;
const STATE_URL = `http://state.labeler.test:${BASE_PORT}/?clear=1&cookie.acme_role=admin`;

const config = (id: string, name: string, pattern: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  enabled: true,
  triggers: [{ type: 'host', pattern }],
  extractions: [],
  transformations: [],
  actions: [{ type: 'page-border', color: '#dc2626', width: 4 }],
  ...extra,
});

const PROD = config('cfg-prod', 'Production Console Guard', '*.labeler.test', {
  extractions: [{ id: 'x1', type: 'cookie', key: 'acme_role', targetVariable: 'ROLE' }],
  transformations: [{ id: 't1', operation: 'to-upper', sourceVariable: 'ROLE' }],
  actions: [
    { type: 'banner', text: 'PRODUCTION · {{$ROLE}}', position: 'top', color: '#dc2626', textColor: '#ffffff' },
    { type: 'page-border', color: '#dc2626', width: 4 },
  ],
});
const STAGING = config('cfg-staging', 'Staging cluster', 'staging.acme.internal');
const LOCAL = config('cfg-local', 'Local dev', 'localhost', { enabled: false });
const BACKGROUND = [PROD, STAGING, LOCAL];

const GRAFANA = config('cfg-grafana', 'Grafana prod', 'grafana.acme.example');
const BILLING = config('cfg-billing', 'Billing admin', 'billing.acme.example', {
  extractions: [{ id: 'x1', type: 'cookie', key: 'tenant', targetVariable: 'TENANT' }],
});

type Stored = { schemaVersion?: number; configurations: Record<string, unknown>[] };

const stored = (panel: Page) =>
  panel.evaluate(
    (libraryKey) =>
      new Promise<Stored>((resolve) =>
        chrome.storage.local.get([libraryKey], (r) => {
          const lib = r[libraryKey] as Stored | undefined;
          resolve({ schemaVersion: lib?.schemaVersion, configurations: lib?.configurations ?? [] });
        }),
      ),
    LIBRARY_KEY,
  );

async function grantClipboard(context: BrowserContext, extensionOrigin: string) {
  void extensionOrigin;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
}

const readClipboard = (panel: Page) => panel.evaluate(() => navigator.clipboard.readText());

/** A real paste (Ctrl/Cmd+V) of `text` with focus on the page body, not in a text field. */
async function pasteAnywhere(panel: Page, text: string) {
  await panel.evaluate((t) => navigator.clipboard.writeText(t), text);
  await panel.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await panel.keyboard.press('ControlOrMeta+V');
}

async function openPanel(
  seedConfigurations: (c: unknown[]) => Promise<void>,
  currentTab: CurrentTabHarness,
  url = PROD_URL,
  configs: unknown[] = BACKGROUND,
) {
  await seedConfigurations(configs);
  const { windowId } = await currentTab.openWindow(url);
  return currentTab.openSidePanel(windowId);
}

async function openManage(panel: Page) {
  await panel.getByTestId('btn-header-manage').click();
  await expect(panel.getByTestId('view-manage')).toBeVisible();
}

/** Waits until the Share dialog is open and has moved focus to Copy share code. */
async function dialogReady(panel: Page) {
  await expect(panel.getByTestId('dialog-share')).toBeVisible();
  await expect(panel.getByTestId('btn-copy-share-code')).toBeFocused();
}

async function shareFromMenu(panel: Page, id: string) {
  await panel.getByTestId(`menu-trigger-${id}`).click();
  await panel.getByTestId(`menu-item-share-${id}`).click();
  await dialogReady(panel);
}

async function shareApplied(panel: Page) {
  await panel.getByTestId('btn-share-applied').click();
  await dialogReady(panel);
}

async function openPasteView(panel: Page) {
  await panel.getByTestId('btn-header-menu').click();
  await panel.getByTestId('menu-item-paste-config').click();
  await expect(panel.getByTestId('view-paste-config')).toBeVisible();
}

async function reviewText(panel: Page, text: string) {
  await panel.getByTestId('input-paste-config').fill(text);
  await panel.getByTestId('btn-review-paste').click();
}

test.describe('Share: open', () => {
  test('opens from the Management View row menu with focus on Copy share code', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openManage(panel);
    await panel.getByTestId('menu-trigger-cfg-staging').click();
    // Share… sits between Disable/Enable and Delete.
    const labels = await panel.locator('[role="menuitem"]').allTextContents();
    expect(labels.indexOf('Share…')).toBe(labels.indexOf('Disable') + 1);
    expect(labels.indexOf('Delete')).toBe(labels.indexOf('Share…') + 1);
    await panel.getByTestId('menu-item-share-cfg-staging').click();

    await expect(panel.getByTestId('dialog-share-title')).toHaveText('Share "Staging cluster"');
    await expect(panel.getByTestId('btn-copy-share-code')).toBeFocused();
    await expect(panel.getByTestId('share-code')).toHaveValue(/^labeler1:[A-Za-z0-9_-]+$/);
    await expect(panel.getByTestId('share-notice')).toContainText('The code is not secret.');
  });

  test('opens from the applied configuration card', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await expect(panel.getByTestId('applied-config-card')).toContainText('Production Console Guard');
    await shareApplied(panel);
    await expect(panel.getByTestId('dialog-share-title')).toHaveText('Share "Production Console Guard"');
    // Share does not open the configuration.
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
  });

  test('the applied card body still opens the configuration', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await panel.getByTestId('btn-open-applied').click();
    await expect(panel.getByTestId('view-current-tab')).toHaveCount(0);
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await expect(panel.getByTestId('input-config-name')).toHaveValue('Production Console Guard');
  });

  // Antigravity finding 9: the card edge shows a pointer, so a click there must open the configuration too.
  test('a click on the edge of the applied card opens the configuration', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await panel.getByTestId('applied-config-card').click({ position: { x: 4, y: 4 } });
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
  });

  test('Escape, the backdrop and Close close it, and focus goes back to the opener', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await shareApplied(panel);
    await panel.keyboard.press('Escape');
    await expect(panel.getByTestId('dialog-share')).toHaveCount(0);
    await expect(panel.getByTestId('btn-share-applied')).toBeFocused();

    await shareApplied(panel);
    await panel.getByTestId('dialog-share').click({ position: { x: 5, y: 5 } });
    await expect(panel.getByTestId('dialog-share')).toHaveCount(0);

    await openManage(panel);
    await shareFromMenu(panel, 'cfg-local');
    await panel.getByTestId('btn-share-close').click();
    await expect(panel.getByTestId('dialog-share')).toHaveCount(0);
    await expect(panel.getByTestId('menu-trigger-cfg-local')).toBeFocused();
  });

  test('Tab stays inside the dialog', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await shareApplied(panel);
    for (let i = 0; i < 8; i++) {
      await panel.keyboard.press('Tab');
      expect(await panel.evaluate(() => !!document.activeElement?.closest('[data-testid="dialog-share"]'))).toBe(true);
    }
  });
});

test.describe('Share: copy and download', () => {
  test('Copy share code writes the code, closes the dialog and shows a message', async ({
    seedConfigurations,
    currentTab,
    context,
    extensionOrigin,
  }) => {
    await grantClipboard(context, extensionOrigin);
    const panel = await openPanel(seedConfigurations, currentTab);
    await shareApplied(panel);
    const code = await panel.getByTestId('share-code').inputValue();
    await panel.getByTestId('btn-copy-share-code').click();

    await expect(panel.getByTestId('dialog-share')).toHaveCount(0);
    await expect(panel.getByTestId('toast-share-copied')).toContainText('Share code copied');
    expect(await readClipboard(panel)).toBe(code);
  });

  test('Copy as JSON writes the envelope with one configuration and no page values', async ({
    seedConfigurations,
    currentTab,
    context,
    extensionOrigin,
  }) => {
    await grantClipboard(context, extensionOrigin);
    // The active tab has the cookie acme_role=admin, which PROD reads.
    const panel = await openPanel(seedConfigurations, currentTab, STATE_URL);
    await openManage(panel);
    await shareFromMenu(panel, 'cfg-prod');
    await panel.getByTestId('btn-copy-share-json').click();
    await expect(panel.getByTestId('toast-share-copied')).toContainText('JSON copied');

    const json = await readClipboard(panel);
    expect(json).toContain('\n  "configurations": [');
    expect(json).toContain('acme_role');
    expect(json).not.toContain('admin');
    const file = JSON.parse(json);
    expect(file.configurations).toHaveLength(1);
    expect(file.configurations[0]).toEqual(PROD);
    expect(file.metadata.name).toBe('Production Console Guard');
  });

  test('a failed clipboard write keeps the dialog open with an error', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await panel.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
    });
    await shareApplied(panel);
    await panel.getByTestId('btn-copy-share-code').click();
    await expect(panel.getByTestId('dialog-share')).toBeVisible();
    await expect(panel.getByTestId('share-error')).toContainText('Could not copy');
    await expect(panel.getByTestId('share-code')).toBeEnabled();
  });

  test('Download .json saves labeler-<slug>.json and keeps the dialog open', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await shareApplied(panel);
    const downloadPromise = panel.waitForEvent('download');
    await panel.getByTestId('btn-share-download').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('labeler-production-console-guard.json');

    const file = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
    expect(file.configurations.map((c: { id: string }) => c.id)).toEqual(['cfg-prod']);
    expect(file.metadata.name).toBe('Production Console Guard');
    await expect(panel.getByTestId('dialog-share')).toBeVisible();
  });
});

test.describe('Paste: paste anywhere', () => {
  test('a pasted share code opens the review, off by default when it reads page data', async ({
    seedConfigurations,
    currentTab,
    context,
    extensionOrigin,
  }) => {
    await grantClipboard(context, extensionOrigin);
    // Make a share code of BILLING in one panel, then paste it into a panel without it.
    const maker = await openPanel(seedConfigurations, currentTab, PROD_URL, [BILLING]);
    await openManage(maker);
    await shareFromMenu(maker, 'cfg-billing');
    const code = await maker.getByTestId('share-code').inputValue();
    await maker.close();

    const panel = await openPanel(seedConfigurations, currentTab);
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
    await pasteAnywhere(panel, code);

    await expect(panel.getByTestId('view-paste-config')).toBeVisible();
    await expect(panel.getByTestId('input-paste-config')).toHaveValue(code);
    await expect(panel.getByTestId('paste-review-name')).toHaveText('Billing admin');
    await expect(panel.getByTestId('paste-review-reads')).toContainText('cookie: tenant');
    await expect(panel.getByTestId('toggle-paste-enable')).not.toBeChecked();
    await expect(panel.getByTestId('paste-enable-hint')).toContainText('Off by default because it reads data from pages.');
  });

  test('other pasted text is ignored', async ({ seedConfigurations, currentTab, context, extensionOrigin }) => {
    await grantClipboard(context, extensionOrigin);
    const panel = await openPanel(seedConfigurations, currentTab);
    await openManage(panel);
    await pasteAnywhere(panel, 'hello world');
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('view-paste-config')).toHaveCount(0);
  });

  test('a paste into a text field is not taken', async ({ seedConfigurations, currentTab, context, extensionOrigin }) => {
    await grantClipboard(context, extensionOrigin);
    const panel = await openPanel(seedConfigurations, currentTab);
    await openManage(panel);
    const search = panel.getByRole('textbox').first();
    await search.focus();
    await panel.evaluate((t) => navigator.clipboard.writeText(t), JSON.stringify(GRAFANA));
    await panel.keyboard.press('ControlOrMeta+V');
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('view-paste-config')).toHaveCount(0);
  });
});

test.describe('Paste: add', () => {
  test('adds a configuration that reads no page data, enabled, at the end with a new id', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify(GRAFANA));
    await expect(panel.getByTestId('paste-review-reads')).toHaveText('Only the page address');
    await expect(panel.getByTestId('toggle-paste-enable')).toBeChecked();
    await expect(panel.getByTestId('btn-add-pasted')).toHaveText('Add as #4');

    const before = await stored(panel);
    await panel.getByTestId('btn-add-pasted').click();

    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('toast-paste-success')).toContainText('Added "Grafana prod" as #4');
    const after = await stored(panel);
    expect(after.schemaVersion).toBe(SCHEMA_VERSION);
    expect(after.configurations).toHaveLength(4);
    expect(after.configurations.slice(0, 3)).toEqual(before.configurations);
    const added = after.configurations[3];
    expect(added.name).toBe('Grafana prod');
    expect(added.enabled).toBe(true);
    expect(added.id).not.toBe('cfg-grafana');
    await expect(panel.getByTestId(`config-card-${added.id}`)).toHaveClass(/is-highlighted/);
  });

  test('adds disabled when Enable it now is off', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [BILLING] }));
    await expect(panel.getByTestId('toggle-paste-enable')).not.toBeChecked();
    await panel.getByTestId('btn-add-pasted').click();
    await expect(panel.getByTestId('toast-paste-success').locator('.toast-message')).toHaveText('Added "Billing admin" as #4 (disabled)');
    const after = await stored(panel);
    expect(after.configurations[3]).toMatchObject({ name: 'Billing admin', enabled: false });
  });

  test('a configuration with a stored id gets the same-id note and a new id', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [STAGING] }));
    await expect(panel.getByTestId('paste-review-same-id')).toContainText('#2 "Staging cluster"');
    await panel.getByTestId('btn-add-pasted').click();
    await expect(panel.getByTestId('toast-paste-success')).toBeVisible();
    const after = await stored(panel);
    expect(after.configurations).toHaveLength(4);
    expect(after.configurations[1]).toEqual(STAGING);
    expect(after.configurations[3].id).not.toBe('cfg-staging');
  });

  test('shows whether it would apply on this tab', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify(config('cfg-app', 'App only', 'app.labeler.test')));
    await expect(panel.getByTestId('paste-review-tab')).toHaveText(
      'Matches, but #1 "Production Console Guard" applies first',
    );
    await reviewText(panel, JSON.stringify(GRAFANA));
    await expect(panel.getByTestId('paste-review-tab')).toHaveText('Does not match this tab');
  });

  test('round trip: a share code added back equals the original except for the id', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await shareApplied(panel);
    const code = await panel.getByTestId('share-code').inputValue();
    await panel.getByTestId('btn-share-close').click();

    await openPasteView(panel);
    await reviewText(panel, code);
    await panel.getByTestId('toggle-paste-enable').check();
    await panel.getByTestId('btn-add-pasted').click();
    await expect(panel.getByTestId('toast-paste-success')).toBeVisible();
    const added = (await stored(panel)).configurations[3];
    expect({ ...added, id: PROD.id }).toEqual(PROD);
  });

  test('a file chosen with Choose .json file is reviewed and added', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await panel.getByTestId('input-paste-file').setInputFiles({
      name: 'labeler-grafana-prod.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [GRAFANA] })),
    });
    await expect(panel.getByTestId('paste-file-name')).toHaveText('labeler-grafana-prod.json');
    await panel.getByTestId('btn-review-paste').click();
    await expect(panel.getByTestId('paste-review-name')).toHaveText('Grafana prod');
  });
});

test.describe('Paste: write failure', () => {
  // Spec rule 16 (Antigravity finding 10: no test).
  test('a failed storage write keeps the view open with the review and the error', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify(GRAFANA));
    const before = await stored(panel);
    await panel.evaluate(() => {
      chrome.storage.local.set = (() => Promise.reject(new Error('QUOTA_BYTES quota exceeded'))) as never;
    });
    await panel.getByTestId('btn-add-pasted').click();
    await expect(panel.getByTestId('paste-error')).toContainText('QUOTA_BYTES');
    await expect(panel.getByTestId('view-paste-config')).toBeVisible();
    await expect(panel.getByTestId('section-paste-review')).toBeVisible();
    expect(await stored(panel)).toEqual(before);
  });
});

test.describe('Paste: open again', () => {
  // Bug found in self-review: opening the view again from the header menu while it is
  // open left the stored item count unknown, so Add stayed disabled.
  test('Add is enabled after the view is opened again from the header menu', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify(GRAFANA));
    await expect(panel.getByTestId('btn-add-pasted')).toHaveText('Add as #4');
    await expect(panel.getByTestId('btn-add-pasted')).toBeEnabled();
  });

  // Code review finding 4: Escape that closes the header menu must not also leave the view.
  test('Escape with the header menu open closes only the menu', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await openPasteView(panel);
    await reviewText(panel, JSON.stringify(GRAFANA));
    await panel.getByTestId('btn-header-menu').click();
    await expect(panel.getByTestId('menu-item-paste-config')).toBeVisible();
    await panel.keyboard.press('Escape');
    await expect(panel.getByTestId('menu-item-paste-config')).toHaveCount(0);
    await expect(panel.getByTestId('view-paste-config')).toBeVisible();
    await expect(panel.getByTestId('section-paste-review')).toBeVisible();
  });
});

test.describe('Paste: errors and cancel', () => {
  const cases: [string, string][] = [
    ['labeler1:%%%', 'not complete or not valid'],
    ['labeler2:abc', 'from a newer Labeler'],
    ['{ "configurations": [unclosed', 'The JSON is not valid'],
    ['{ "foo": 1 }', 'No configuration found'],
    [JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [GRAFANA, BILLING] }), 'This holds 2 configurations'],
    [JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [{ id: 'x', name: '' }] }), 'The configuration is not valid'],
  ];

  test('rejects input that is not one valid configuration and stores nothing', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    const before = await stored(panel);
    await openPasteView(panel);
    for (const [input, message] of cases) {
      await reviewText(panel, input);
      await expect(panel.getByTestId('paste-error')).toContainText(message);
      await expect(panel.getByTestId('section-paste-review')).toHaveCount(0);
      await expect(panel.getByTestId('input-paste-config')).toHaveValue(input);
    }
    expect(await stored(panel)).toEqual(before);
  });

  test('Back returns to the view that opened it, and stores nothing', async ({
    seedConfigurations,
    currentTab,
    context,
    extensionOrigin,
  }) => {
    await grantClipboard(context, extensionOrigin);
    const panel = await openPanel(seedConfigurations, currentTab);
    const before = await stored(panel);
    await pasteAnywhere(panel, JSON.stringify(GRAFANA));
    await expect(panel.getByTestId('section-paste-review')).toBeVisible();
    await panel.getByTestId('btn-back').click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();

    await openManage(panel);
    await openPasteView(panel);
    await panel.keyboard.press('Escape');
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    expect(await stored(panel)).toEqual(before);
  });
});

test.describe('Full import: Add it instead', () => {
  async function importText(panel: Page, text: string) {
    await panel.getByTestId('btn-header-menu').click();
    await panel.getByTestId('menu-item-import-export').click();
    await panel.getByTestId('input-import-json').fill(text);
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toBeVisible();
  }

  test('a file with one configuration offers Add it instead, which opens the review', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    const before = await stored(panel);
    await importText(panel, JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [GRAFANA] }));
    await panel.getByTestId('btn-confirm-add-instead').click();

    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    await expect(panel.getByTestId('view-paste-config')).toBeVisible();
    await expect(panel.getByTestId('paste-review-name')).toHaveText('Grafana prod');
    expect(await stored(panel)).toEqual(before);

    // Back returns to the Import / Export View.
    await panel.getByTestId('btn-back').click();
    await expect(panel.getByTestId('view-import-export')).toBeVisible();
  });

  test('a file with two configurations has no Add it instead', async ({ seedConfigurations, currentTab }) => {
    const panel = await openPanel(seedConfigurations, currentTab);
    await importText(panel, JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: [GRAFANA, BILLING] }));
    await expect(panel.getByTestId('btn-confirm-proceed')).toBeVisible();
    await expect(panel.getByTestId('btn-confirm-add-instead')).toHaveCount(0);
  });
});
