import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * The Meta Tag source in the Stage 2 editor (specs/06-user-interface/spec.md, "Stage 2: Meta Tag
 * source"; specs/02-extract/meta-tag/spec.md).
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;

async function openPanel(context: BrowserContext, extensionId: string): Promise<Page> {
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/index.html`);
  return panel;
}

async function openEdit(panel: Page): Promise<void> {
  await panel.click('[data-testid="btn-header-manage"]');
  await panel.locator('[data-testid^="menu-trigger-"]').first().click();
  await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
  await expect(panel.getByTestId('view-add-config')).toBeVisible();
}

async function save(panel: Page): Promise<void> {
  await panel.getByTestId('btn-save-config').click();
  await expect(panel.getByTestId('view-add-config')).toHaveCount(0);
}

async function storedExtractions(panel: Page): Promise<Record<string, unknown>[]> {
  const stored = await panel.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return ((res[key] as { configurations?: Array<{ extractions: Record<string, unknown>[] }> } | undefined)?.configurations) ?? [];
  }, LIBRARY_KEY);
  return stored[0].extractions;
}

async function addMetaRow(panel: Page): Promise<void> {
  await panel.getByTestId('btn-header-add').click();
  await panel.getByTestId('input-config-name').fill('Signed-in user');
  await panel.getByTestId('input-config-domain').fill('state.labeler.test');
  await panel.getByTestId('btn-add-extraction').click();
  await panel.getByTestId('extraction-row-source-0').selectOption('meta');
}

test.describe('Meta Tag source in the Stage 2 editor', () => {
  test('add a Meta Tag row; the banner shows the signed-in user', async ({ page, context, extensionId }) => {
    const panel = await openPanel(context, extensionId);

    await test.step('Meta Tag row fields and help text', async () => {
      await addMetaRow(panel);
      const name = panel.getByTestId('extraction-row-metaName-0');
      await expect(name).toBeVisible();
      await expect(name).toHaveAttribute('placeholder', 'e.g. user-login');
      await expect(panel.getByTestId('extraction-row-metaAttribute-0')).toHaveValue('name');
      await expect(panel.getByTestId('extraction-row-pattern-0')).toBeVisible();
      await expect(panel.getByTestId('extraction-row-jsonPath-0')).toHaveCount(0);
      await expect(panel.getByTestId('extraction-row-cookieName-0')).toHaveCount(0);
      await expect(panel.getByTestId('extraction-row-storageKey-0')).toHaveCount(0);
      await expect(panel.getByTestId('extraction-row-meta-help-0')).toHaveText(
        'Reads the content of a <meta> element in the page head. Example: user-login on GitHub.'
      );
    });

    await test.step('Fill and save the standard stored form', async () => {
      await panel.getByTestId('extraction-row-metaName-0').fill('  user-login  ');
      await panel.getByTestId('extraction-row-targetVariable-0').fill('user_name');
      await panel.getByTestId('extraction-row-defaultValue-0').fill('signed out');
      await panel.getByTestId('select-action-type').selectOption('banner');
      await panel.getByTestId('input-banner-text').fill('user: {{$user_name}}');
      await save(panel);
      const [saved] = await storedExtractions(panel);
      expect(saved).toMatchObject({
        type: 'meta',
        key: 'user-login',
        defaultValue: 'signed out',
        targetVariable: 'user_name',
      });
      expect(saved).not.toHaveProperty('attribute');
    });

    await test.step('The page shows the user, and the default when signed out', async () => {
      await page.goto(`${STATE}/?clear=1&meta.user-login=octocat`);
      await expect(page.getByTestId('indicator-banner-top')).toHaveText('user: octocat');
      await page.goto(`${STATE}/?clear=1`);
      await expect(page.getByTestId('indicator-banner-top')).toHaveText('user: signed out');
    });

    await test.step('Match On property is saved, and an unchanged save keeps it', async () => {
      await openEdit(panel);
      await panel.getByTestId('extraction-row-metaName-0').fill('og:site_name');
      await panel.getByTestId('extraction-row-metaAttribute-0').selectOption('property');
      await panel.getByTestId('extraction-row-pattern-0').fill('^(\\w+)');
      await save(panel);
      const [afterFirstSave] = await storedExtractions(panel);
      expect(afterFirstSave).toMatchObject({
        type: 'meta',
        key: 'og:site_name',
        attribute: 'property',
        capture: { pattern: '^(\\w+)' },
        defaultValue: 'signed out',
        targetVariable: 'user_name',
      });
      await openEdit(panel);
      await expect(panel.getByTestId('extraction-row-metaAttribute-0')).toHaveValue('property');
      await save(panel);
      expect(await storedExtractions(panel)).toEqual([afterFirstSave]);
      await page.goto(`${STATE}/?clear=1&metaprop.og:site_name=Acme%20Docs`);
      await expect(page.getByTestId('indicator-banner-top')).toHaveText('user: Acme');
    });
    await panel.close();
  });

  test('validation: an empty Meta Name and an invalid Pattern block save', async ({ context, extensionId }) => {
    const panel = await openPanel(context, extensionId);
    await addMetaRow(panel);
    await panel.getByTestId('extraction-row-targetVariable-0').fill('user_name');

    await panel.getByTestId('extraction-row-metaName-0').fill('   ');
    await panel.getByTestId('btn-save-config').click();
    await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Meta name is required.');
    await expect(panel.getByTestId('view-add-config')).toBeVisible();

    await panel.getByTestId('extraction-row-metaName-0').fill('user-login');
    await panel.getByTestId('extraction-row-pattern-0').fill('(');
    await panel.getByTestId('btn-save-config').click();
    await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Pattern is not a valid regular expression.');
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await panel.close();
  });
});
