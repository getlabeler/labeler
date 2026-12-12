import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * The Cookie source in the Stage 2 editor (specs/06-user-interface/spec.md, "Stage 2: Cookie
 * source" and "Stage 2: Pattern field"; specs/02-extract/cookies/spec.md).
 */
const CONSOLE = `http://console.labeler.test:${BASE_PORT}`;
const ACCOUNT_PATTERN = '^arn:aws[\\w-]*:[^:]*::(\\d{12}):';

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
    return (res[key] as { configurations?: Array<{ extractions: Record<string, unknown>[] }> } | undefined)?.configurations ?? [];
  }, LIBRARY_KEY);
  return stored[0].extractions;
}

/** Starts a new configuration for the console with one Cookie row. */
async function addCookieRow(panel: Page): Promise<void> {
  await panel.getByTestId('btn-header-add').click();
  await panel.getByTestId('input-config-name').fill('Cloud console account');
  await panel.getByTestId('input-config-domain').fill('console.labeler.test');
  await panel.getByTestId('btn-add-extraction').click();
  await panel.getByTestId('extraction-row-source-0').selectOption('cookie');
}

test.describe('Cookie source in the Stage 2 editor', () => {
  test('add a Cookie row with JSON Path and Pattern; the console banner shows the account', async ({
    page,
    context,
    extensionId,
  }) => {
    const panel = await openPanel(context, extensionId);
    const banner = page.getByTestId('indicator-banner-top');

    await test.step('Cookie row fields and help text', async () => {
      await addCookieRow(panel);
      await expect(panel.getByTestId('extraction-row-cookieName-0')).toBeVisible();
      await expect(panel.getByTestId('extraction-row-cookieName-0')).toHaveAttribute('placeholder', 'e.g. session_role');
      await expect(panel.getByTestId('extraction-row-jsonPath-0')).toBeVisible();
      await expect(panel.getByTestId('extraction-row-pattern-0')).toBeVisible();
      await expect(panel.getByTestId('extraction-row-storageKey-0')).toHaveCount(0);
      await expect(panel.getByTestId('extraction-row-subdomain-0')).toHaveCount(0);
      const help = panel.getByTestId('extraction-row-cookie-help-0');
      await expect(help).toBeVisible();
      await expect(help).toContainText('HttpOnly');
      await expect(help).toHaveText(
        'Only cookies that the page can read. HttpOnly cookies cannot be read, so the fallback value is used.',
      );
      await expect(panel.getByTestId('extraction-row-pattern-help-0')).toHaveText(
        'Optional regex. Capture group 1 is used; with no groups, the whole match.',
      );
    });

    await test.step('Fill and save', async () => {
      await panel.getByTestId('extraction-row-cookieName-0').fill('  console-userInfo  ');
      await panel.getByTestId('extraction-row-jsonPath-0').fill('arn');
      await panel.getByTestId('extraction-row-pattern-0').fill(ACCOUNT_PATTERN);
      await panel.getByTestId('extraction-row-targetVariable-0').fill('ACCOUNT_ID');
      await panel.getByTestId('extraction-row-defaultValue-0').fill('unknown');
      await panel.getByTestId('select-action-type').selectOption('banner');
      await panel.getByTestId('input-banner-text').fill('Account {{$ACCOUNT_ID}}');
      await save(panel);
      const [ext] = await storedExtractions(panel);
      expect(ext).toMatchObject({
        type: 'cookie',
        key: 'console-userInfo',
        jsonPath: 'arn',
        capture: { pattern: ACCOUNT_PATTERN },
        defaultValue: 'unknown',
        targetVariable: 'ACCOUNT_ID',
      });
    });

    await test.step('The console shows the account', async () => {
      await page.goto(`${CONSOLE}/?account=999988887777&role=assumed-role`);
      await expect(banner).toHaveText('Account 999988887777');
      await page.goto(`${CONSOLE}/?signout=1`);
      await expect(banner).toHaveText('Account unknown');
    });

    await test.step('A cleared Pattern and JSON Path are removed', async () => {
      await openEdit(panel);
      await panel.getByTestId('extraction-row-pattern-0').fill('   ');
      await panel.getByTestId('extraction-row-jsonPath-0').fill('');
      await save(panel);
      const [ext] = await storedExtractions(panel);
      expect(ext).not.toHaveProperty('capture');
      expect(ext).not.toHaveProperty('jsonPath');
    });
    await panel.close();
  });

  test('validation: an empty Cookie Name and an invalid Pattern block save', async ({ context, extensionId }) => {
    const panel = await openPanel(context, extensionId);
    await addCookieRow(panel);
    await panel.getByTestId('extraction-row-targetVariable-0').fill('ACCOUNT_ID');

    await test.step('Empty Cookie Name', async () => {
      await panel.getByTestId('extraction-row-cookieName-0').fill('   ');
      await panel.getByTestId('btn-save-config').click();
      await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Cookie name is required.');
      await expect(panel.getByTestId('view-add-config')).toBeVisible();
    });

    await test.step('Empty Cookie Name and invalid Pattern: the key error shows', async () => {
      await panel.getByTestId('extraction-row-pattern-0').fill('(');
      await panel.getByTestId('btn-save-config').click();
      await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Cookie name is required.');
      await expect(panel.getByTestId('view-add-config')).toBeVisible();
    });

    await test.step('Invalid Pattern', async () => {
      await panel.getByTestId('extraction-row-cookieName-0').fill('console-userInfo');
      await panel.getByTestId('btn-save-config').click();
      await expect(panel.getByTestId('extraction-row-error-0')).toHaveText('Pattern is not a valid regular expression.');
      await expect(panel.getByTestId('view-add-config')).toBeVisible();
    });

    await test.step('A valid Pattern saves', async () => {
      await panel.getByTestId('extraction-row-pattern-0').fill(ACCOUNT_PATTERN);
      await save(panel);
    });
    await panel.close();
  });

  test('round trip: a cookie extraction with capture opens as an editable row and preserves id and capture.group', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const cookieExt = {
      type: 'cookie',
      key: 'console-userInfo',
      jsonPath: 'arn',
      capture: { pattern: ACCOUNT_PATTERN, group: 1 },
      targetVariable: 'ACCOUNT_ID',
      id: 'e1',
    };
    await seedConfigurations([
      {
        id: 'rt',
        name: 'Round trip',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'console.labeler.test' }],
        extractions: [cookieExt],
        transformations: [],
        actions: [],
      },
    ]);
    const panel = await openPanel(context, extensionId);
    await openEdit(panel);
    await expect(panel.getByTestId('extraction-row-readonly-0')).toHaveCount(0);
    await expect(panel.getByTestId('extraction-row-source-0')).toHaveValue('cookie');
    await expect(panel.getByTestId('extraction-row-cookieName-0')).toHaveValue('console-userInfo');
    await expect(panel.getByTestId('extraction-row-jsonPath-0')).toHaveValue('arn');
    await expect(panel.getByTestId('extraction-row-pattern-0')).toHaveValue(ACCOUNT_PATTERN);
    await save(panel);
    const [ext] = await storedExtractions(panel);
    expect(ext).toEqual({
      type: 'cookie',
      key: 'console-userInfo',
      jsonPath: 'arn',
      capture: { pattern: ACCOUNT_PATTERN, group: 1 },
      targetVariable: 'ACCOUNT_ID',
      id: 'e1',
    });
    await panel.close();
  });
});
