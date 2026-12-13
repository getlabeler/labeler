import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Ticket 04 validation steps 1 to 8: Local Storage and Session Storage sources in the
 * Stage 2 editor (specs/06-user-interface/spec.md, "Stage 2: Storage sources").
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;

async function openPanel(context: import('@playwright/test').BrowserContext, extensionId: string): Promise<Page> {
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

test.describe('Storage sources in the Stage 2 editor', () => {
  test('steps 1-6: add Local Storage and Session Storage rows, show values, block an empty key', async ({
    page,
    context,
    extensionId,
  }) => {
    const panel = await openPanel(context, extensionId);
    const banner = page.getByTestId('indicator-banner-top');

    await test.step('1. Add Local Storage', async () => {
      await panel.getByTestId('btn-header-add').click();
      await panel.getByTestId('input-config-name').fill('Workspace');
      await panel.getByTestId('input-config-domain').fill('state.labeler.test');
      await panel.getByTestId('btn-add-extraction').click();
      await panel.getByTestId('extraction-row-source-0').selectOption('local-storage');
      await expect(panel.getByTestId('extraction-row-storageKey-0')).toBeVisible();
      await expect(panel.getByTestId('extraction-row-subdomain-0')).toHaveCount(0);
      await panel.getByTestId('extraction-row-storageKey-0').fill('active_workspace');
      await panel.getByTestId('extraction-row-targetVariable-0').fill('WS');
      await panel.getByTestId('extraction-row-defaultValue-0').fill('none');
      await panel.getByTestId('select-action-type').selectOption('banner');
      await panel.getByTestId('input-banner-text').fill('WS {{$WS}}');
      await save(panel);
      const [ext] = await storedExtractions(panel);
      expect(ext).toMatchObject({
        type: 'local-storage',
        key: 'active_workspace',
        targetVariable: 'WS',
        defaultValue: 'none',
      });
    });

    await test.step('2. The page shows the stored value', async () => {
      await page.goto(`${STATE}/?clear=1&local.active_workspace=ws-prod-99`);
      await expect(banner).toContainText('WS ws-prod-99');
    });

    await test.step('3. The fallback shows when the key is missing', async () => {
      await page.goto(`${STATE}/?clear=1`);
      await expect(banner).toContainText('WS none');
    });

    await test.step('4. Add Session Storage', async () => {
      await openEdit(panel);
      await panel.getByTestId('btn-add-extraction').click();
      await panel.getByTestId('extraction-row-source-1').selectOption('session-storage');
      await panel.getByTestId('extraction-row-storageKey-1').fill('active_role');
      await panel.getByTestId('extraction-row-targetVariable-1').fill('ROLE');
      // A configuration with one action opens with that action in the editor.
      await panel.getByTestId('input-banner-text').fill('WS {{$WS}} / {{$ROLE}}');
      await save(panel);
      const exts = await storedExtractions(panel);
      expect(exts[1]).toMatchObject({ type: 'session-storage', key: 'active_role', targetVariable: 'ROLE' });
      expect(exts[1]).not.toHaveProperty('defaultValue');
    });

    await test.step('5. Both values show on the page', async () => {
      await page.goto(`${STATE}/?clear=1&local.active_workspace=ws-dev-01&session.active_role=viewer`);
      await expect(banner).toContainText('WS ws-dev-01 / viewer');
    });

    await test.step('6. An empty Storage Key blocks save', async () => {
      await openEdit(panel);
      await panel.getByTestId('extraction-row-storageKey-0').fill('');
      await panel.getByTestId('btn-save-config').click();
      await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Storage key is required.');
      await expect(panel.getByTestId('view-add-config')).toBeVisible();
    });
    await panel.close();
  });

  test('steps 7-8: round trip preserves fields, URL regex stays read-only, source change keeps only the id', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const storedLocal = {
      type: 'local-storage',
      key: 'user_session',
      jsonPath: 'user.organization.tier',
      capture: { pattern: '^(\\w+)' },
      targetVariable: 'TIER',
      id: 'e1',
    };
    const urlRegex = { type: 'url', part: 'href', capture: { pattern: '^https?://([a-z]+)\\.' }, targetVariable: 'SUB' };
    await seedConfigurations([
      {
        id: 'rt',
        name: 'Round trip',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
        extractions: [storedLocal, urlRegex],
        transformations: [],
        actions: [],
      },
    ]);
    const panel = await openPanel(context, extensionId);

    await test.step('7. Round trip', async () => {
      await openEdit(panel);
      await expect(panel.getByTestId('extraction-row-source-0')).toHaveValue('local-storage');
      await expect(panel.getByTestId('extraction-row-storageKey-0')).toHaveValue('user_session');
      await expect(panel.getByTestId('extraction-row-readonly-1')).toBeVisible();
      await save(panel);
      const exts = await storedExtractions(panel);
      expect(exts[0]).toEqual({
        type: 'local-storage',
        key: 'user_session',
        jsonPath: 'user.organization.tier',
        capture: { pattern: '^(\\w+)' },
        targetVariable: 'TIER',
        id: 'e1',
      });
      expect(exts[1]).toEqual(urlRegex);
    });

    await test.step('8. Source change', async () => {
      await openEdit(panel);
      await panel.getByTestId('extraction-row-source-0').selectOption('path');
      await save(panel);
      const exts = await storedExtractions(panel);
      expect(exts[0]).toEqual({ type: 'url', part: 'pathname', targetVariable: 'TIER', id: 'e1' });
    });
    await panel.close();
  });
});
