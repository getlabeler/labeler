import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Ticket 05 validation steps 1 to 6: the JSON Path field of a storage row
 * (specs/02-extract/storage/json-path/spec.md).
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;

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

async function storedRow(panel: Page): Promise<Record<string, unknown>> {
  const stored = await panel.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return ((res[key] as { configurations?: Array<{ extractions: Record<string, unknown>[] }> } | undefined)?.configurations) ?? [];
  }, LIBRARY_KEY);
  return stored[0].extractions[0];
}

test('JSON Path of a Local Storage row: steps 1-6', async ({ page, context, extensionId }) => {
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/index.html`);
  const banner = page.getByTestId('indicator-banner-top');
  const pageErrors: Error[] = [];
  page.on('pageerror', (e) => pageErrors.push(e));

  await test.step('1. Add a storage row with a JSON Path', async () => {
    await panel.getByTestId('btn-header-add').click();
    await panel.getByTestId('input-config-name').fill('Tier');
    await panel.getByTestId('input-config-domain').fill('state.labeler.test');
    await panel.getByTestId('btn-add-extraction').click();
    await panel.getByTestId('extraction-row-source-0').selectOption('local-storage');
    await panel.getByTestId('extraction-row-storageKey-0').fill('user_session');
    await expect(panel.getByTestId('extraction-row-jsonPath-0')).toHaveAttribute('placeholder', 'e.g. user.organization.tier');
    await panel.getByTestId('extraction-row-jsonPath-0').fill('user.organization.tier');
    await panel.getByTestId('extraction-row-targetVariable-0').fill('TIER');
    await panel.getByTestId('extraction-row-defaultValue-0').fill('unknown');
    await panel.getByTestId('select-action-type').selectOption('banner');
    await panel.getByTestId('input-banner-text').fill('TIER {{$TIER}}');
    await save(panel);
    expect(await storedRow(panel)).toMatchObject({ jsonPath: 'user.organization.tier' });
  });

  await test.step('2. The nested value shows', async () => {
    await page.goto(`${STATE}/?clear=1`);
    await page.getByTestId('btn-set-local-json').click();
    await page.goto(`${STATE}/`);
    await expect(banner).toHaveText('TIER enterprise-sandbox');
  });

  await test.step('3. An array index in the path', async () => {
    await openEdit(panel);
    await panel.getByTestId('extraction-row-jsonPath-0').fill('user.roles[0]');
    await save(panel);
    await page.goto(`${STATE}/`);
    await expect(banner).toHaveText('TIER admin');
  });

  await test.step('4. Broken JSON gives the fallback, with no page error', async () => {
    await page.getByTestId('btn-set-local-json-broken').click();
    await page.goto(`${STATE}/`);
    await expect(banner).toHaveText('TIER unknown');
    expect(pageErrors).toEqual([]);
  });

  await test.step('5. A cleared JSON Path is removed', async () => {
    await openEdit(panel);
    await panel.getByTestId('extraction-row-jsonPath-0').fill('');
    await save(panel);
    expect(await storedRow(panel)).not.toHaveProperty('jsonPath');
    await page.goto(`${STATE}/`);
    await expect(banner).toHaveText('TIER not-json-{');
  });

  await test.step('6. The field is empty when the row opens again', async () => {
    await openEdit(panel);
    await expect(panel.getByTestId('extraction-row-jsonPath-0')).toHaveValue('');
  });
  await panel.close();
});
