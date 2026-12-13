import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, LIBRARY_KEY, SCHEMA_VERSION, type CurrentTabHarness } from './fixtures/extension';

/**
 * Import / Export View (specs/05-configuration/import-export/spec.md).
 * Export downloads the valid configurations as labeler-config.json; import
 * replaces all stored items, after a confirmation when storage is not empty.
 */

const config = (id: string, name: string) => ({
  id,
  name,
  enabled: true,
  triggers: [{ type: 'host', pattern: `${id}.labeler.test` }],
  extractions: [],
  transformations: [],
  actions: [{ type: 'page-border', color: '#FF0000', width: 4 }],
});

const EXISTING = [config('cfg-a', 'Alpha'), config('cfg-b', 'Bravo'), config('cfg-c', 'Charlie')];

const envelope = (configurations: unknown[]) =>
  JSON.stringify(
    {
      schemaVersion: SCHEMA_VERSION,
      metadata: { name: 'Exported Labeler Rules', updatedAt: '2026-11-24T10:00:00Z' },
      configurations,
    },
    null,
    2,
  );

type Stored = { schemaVersion?: number; configurations: { id: string; name?: string }[] };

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

const ids = (items: { id?: string }[]) => items.map((c) => c.id);

async function openImportExport(
  seedConfigurations: (c: unknown[], options?: { allowInvalid?: boolean }) => Promise<void>,
  currentTab: CurrentTabHarness,
  configs: unknown[],
  options?: { allowInvalid?: boolean },
) {
  await seedConfigurations(configs, options);
  const panel = await currentTab.openSidePanel();
  await panel.getByTestId('btn-header-menu').click();
  await panel.getByTestId('menu-item-import-export').click();
  await expect(panel.getByTestId('view-import-export')).toBeVisible();
  return panel;
}

test.describe('Import / Export View: navigation', () => {
  test('opens from the header menu and Back returns to Manage', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    await expect(panel.getByTestId('btn-header-menu')).toBeVisible();
    await expect(panel.locator('.header-more-menu')).toHaveClass(/active/);

    await panel.getByTestId('btn-back').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('view-import-export')).toHaveCount(0);
    await expect(panel.locator('.header-more-menu')).not.toHaveClass(/active/);
  });

  test('Manage in the header also leaves the view', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    await panel.getByTestId('btn-header-manage').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
  });
});

test.describe('Import / Export View: export', () => {
  test('downloads labeler-config.json with every configuration in the envelope', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const five = ['1', '2', '3', '4', '5'].map((n) => config(`cfg-${n}`, `Config ${n}`));
    const panel = await openImportExport(seedConfigurations, currentTab, five);
    await expect(panel.getByTestId('export-status')).toHaveText('5 configurations');

    const downloadPromise = panel.waitForEvent('download');
    await panel.getByTestId('btn-export').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('labeler-config.json');

    const file = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
    expect(file.schemaVersion).toBe(SCHEMA_VERSION);
    expect(file.metadata.name).toBe('Exported Labeler Rules');
    expect(Number.isNaN(Date.parse(file.metadata.updatedAt))).toBe(false);
    expect(ids(file.configurations)).toEqual(['cfg-1', 'cfg-2', 'cfg-3', 'cfg-4', 'cfg-5']);
    expect(file.configurations[0]).toMatchObject(five[0]);
  });

  test('skips invalid stored items and says so', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(
      seedConfigurations,
      currentTab,
      [config('cfg-a', 'Alpha'), { name: 'No id' }, config('cfg-b', 'Bravo')],
      { allowInvalid: true },
    );
    await expect(panel.getByTestId('export-skipped-note')).toHaveText('1 invalid item will not be exported.');

    const downloadPromise = panel.waitForEvent('download');
    await panel.getByTestId('btn-export').click();
    const file = JSON.parse(fs.readFileSync((await (await downloadPromise).path())!, 'utf8'));
    expect(ids(file.configurations)).toEqual(['cfg-a', 'cfg-b']);
  });

  test('is disabled when nothing is stored', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, []);
    await expect(panel.getByTestId('btn-export')).toBeDisabled();
    await expect(panel.getByTestId('export-status')).toHaveText('Nothing to export');
  });
});

test.describe('Import / Export View: import', () => {
  test('pasted JSON imports into empty storage without a confirmation', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, []);
    await expect(panel.getByTestId('btn-import')).toBeDisabled();

    await panel.getByTestId('input-import-json').fill(envelope([config('cfg-x', 'X-ray'), config('cfg-y', 'Yankee')]));
    await panel.getByTestId('btn-import').click();

    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    await expect(panel.getByTestId('toast-import-success').locator('.toast-message')).toHaveText('Imported 2 configurations');
    await expect(panel.getByTestId('config-card-cfg-x')).toBeVisible();
    await expect(panel.getByTestId('config-card-cfg-y')).toBeVisible();

    const data = await stored(panel);
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(ids(data.configurations)).toEqual(['cfg-x', 'cfg-y']);
  });

  test('a chosen file replaces existing data after Proceed', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);

    await panel.getByTestId('input-import-file').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(envelope([config('cfg-new', 'New one')])),
    });
    await expect(panel.getByTestId('import-file-name')).toHaveText('backup.json');
    await expect(panel.getByTestId('input-import-json')).toHaveValue(/cfg-new/);

    await panel.getByTestId('btn-import').click();
    const dialog = panel.getByTestId('dialog-confirm-import');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Replace all configurations?');
    await expect(dialog).toContainText(
      'You have 3 configurations. This import deletes all of them and adds 1 configuration from the file. You cannot undo this.',
    );
    await expect(panel.getByTestId('btn-confirm-cancel')).toBeFocused();

    await panel.getByTestId('btn-confirm-proceed').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('toast-import-success').locator('.toast-message')).toHaveText('Imported 1 configuration');
    await expect(panel.getByTestId('config-card-cfg-new')).toBeVisible();
    await expect(panel.getByTestId('config-card-cfg-a')).toHaveCount(0);

    const data = await stored(panel);
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(ids(data.configurations)).toEqual(['cfg-new']);
  });

  test('the confirmation counts invalid stored items, and Proceed removes them', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openImportExport(
      seedConfigurations,
      currentTab,
      [config('cfg-a', 'Alpha'), { name: 'No id' }],
      { allowInvalid: true },
    );
    await panel.getByTestId('input-import-json').fill(envelope([config('cfg-z', 'Zulu')]));
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toContainText('You have 2 configurations.');
    await panel.getByTestId('btn-confirm-proceed').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    expect(ids((await stored(panel)).configurations)).toEqual(['cfg-z']);
  });

  test('Cancel keeps the view, the text and the stored data', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    const text = envelope([config('cfg-new', 'New one')]);
    await panel.getByTestId('input-import-json').fill(text);

    await panel.getByTestId('btn-import').click();
    await panel.getByTestId('btn-confirm-cancel').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    await expect(panel.getByTestId('view-import-export')).toBeVisible();
    await expect(panel.getByTestId('input-import-json')).toHaveValue(text);
    expect(ids((await stored(panel)).configurations)).toEqual(['cfg-a', 'cfg-b', 'cfg-c']);

    // Escape cancels too.
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toBeVisible();
    await panel.keyboard.press('Escape');
    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    // Focus returns to the Import button.
    await expect(panel.getByTestId('btn-import')).toBeFocused();
    expect(ids((await stored(panel)).configurations)).toEqual(['cfg-a', 'cfg-b', 'cfg-c']);

    // A click on the backdrop cancels too.
    await panel.getByTestId('btn-import').click();
    await panel.getByTestId('dialog-confirm-import').click({ position: { x: 5, y: 5 } });
    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    expect(ids((await stored(panel)).configurations)).toEqual(['cfg-a', 'cfg-b', 'cfg-c']);
  });

  test('Tab stays inside the confirmation dialog', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    await panel.getByTestId('input-import-json').fill(envelope([config('cfg-new', 'New one')]));
    await panel.getByTestId('btn-import').click();

    // A file with one configuration also has Add it instead (share-configuration spec rule 19).
    await expect(panel.getByTestId('btn-confirm-cancel')).toBeFocused();
    await panel.keyboard.press('Tab');
    await expect(panel.getByTestId('btn-confirm-add-instead')).toBeFocused();
    await panel.keyboard.press('Tab');
    await expect(panel.getByTestId('btn-confirm-proceed')).toBeFocused();
    await panel.keyboard.press('Tab');
    await expect(panel.getByTestId('btn-confirm-cancel')).toBeFocused();
    await panel.keyboard.press('Shift+Tab');
    await expect(panel.getByTestId('btn-confirm-proceed')).toBeFocused();
  });

  test('an empty list replaces existing data after Proceed', async ({ seedConfigurations, currentTab }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    await panel.getByTestId('input-import-json').fill(envelope([]));
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toContainText('adds 0 configurations');
    await panel.getByTestId('btn-confirm-proceed').click();

    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('empty-state')).toBeVisible();
    await expect(panel.getByTestId('toast-import-success')).toContainText('Imported 0 configurations');
    const data = await stored(panel);
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(data.configurations).toEqual([]);

    await panel.getByTestId('btn-toast-dismiss').click();
    await expect(panel.getByTestId('toast-import-success')).toHaveCount(0);
  });

  test('a storage change while the confirmation is open cancels the import', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
    await panel.getByTestId('input-import-json').fill(envelope([config('cfg-new', 'New one')]));
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toContainText('You have 3 configurations.');

    // Another window adds a configuration.
    await panel.evaluate(
      ({ libraryKey, schemaVersion, added }) =>
        new Promise<void>((resolve) =>
          chrome.storage.local.get([libraryKey], (r) => {
            const existing = ((r[libraryKey] as { configurations?: unknown[] } | undefined)?.configurations) ?? [];
            chrome.storage.local.set(
              { [libraryKey]: { schemaVersion, configurations: [...existing, added] } },
              () => resolve(),
            );
          }),
        ),
      { libraryKey: LIBRARY_KEY, schemaVersion: SCHEMA_VERSION, added: config('cfg-d', 'Delta') },
    );

    await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
    await expect(panel.getByTestId('import-error')).toContainText('The stored configurations changed');
    expect(ids((await stored(panel)).configurations)).toEqual(['cfg-a', 'cfg-b', 'cfg-c', 'cfg-d']);

    // A new attempt confirms against the new count.
    await panel.getByTestId('btn-import').click();
    await expect(panel.getByTestId('dialog-confirm-import')).toContainText('You have 4 configurations.');
  });

  const blocked: { name: string; text: string; error: RegExp }[] = [
    { name: 'corrupted JSON', text: '{"configurations": [unclosed', error: /The JSON is not valid/ },
    { name: 'missing schemaVersion', text: '{"foo": []}', error: /schemaVersion/ },
    {
      name: 'newer schemaVersion',
      text: JSON.stringify({ schemaVersion: 2, configurations: [] }),
      error: /This file is from a newer Labeler\. Update Labeler\./,
    },
    {
      name: 'an invalid item',
      text: envelope([config('cfg-ok', 'Fine'), { name: 'No id' }]),
      error: /1 item is not valid\. Nothing was imported\.[\s\S]*Item 2/,
    },
    {
      name: 'duplicate IDs',
      text: envelope([config('config-1', 'One'), config('config-1', 'Two')]),
      error: /Duplicate configuration IDs[\s\S]*config-1/,
    },
  ];

  for (const { name, text, error } of blocked) {
    test(`blocks an import with ${name} and leaves storage unchanged`, async ({ seedConfigurations, currentTab }) => {
      const panel = await openImportExport(seedConfigurations, currentTab, EXISTING);
      await panel.getByTestId('input-import-json').fill(text);
      await panel.getByTestId('btn-import').click();

      await expect(panel.getByTestId('import-error')).toHaveText(error);
      await expect(panel.getByTestId('dialog-confirm-import')).toHaveCount(0);
      await expect(panel.getByTestId('view-import-export')).toBeVisible();
      expect(ids((await stored(panel)).configurations)).toEqual(['cfg-a', 'cfg-b', 'cfg-c']);

      // Editing the text clears the error.
      await panel.getByTestId('input-import-json').fill('[]');
      await expect(panel.getByTestId('import-error')).toHaveCount(0);
    });
  }
});
