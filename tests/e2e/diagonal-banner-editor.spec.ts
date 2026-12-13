import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * specs/04-action/diagonal-banner/spec.md §1.10, ticket tasks/diagonal-banner/02-editor-diagonal-banner.md.
 * The steps run in one flow, in the order of the ticket's validation steps 1–6; step 7 is a
 * separate test because it starts from seeded JSON.
 */

type StoredAction = Record<string, unknown> & { type: string };
type StoredConfig = { name: string; actions: StoredAction[] };

const SITE_URL = `http://app.labeler.test:${BASE_PORT}/`;
const $ = (id: string) => `[data-testid="${id}"]`;

async function storedConfigs(page: Page): Promise<StoredConfig[]> {
  return page.evaluate(
    (key) =>
      new Promise<StoredConfig[]>((resolve) =>
        chrome.storage.local.get(key, (res) =>
          resolve(((res[key] as { configurations?: StoredConfig[] } | undefined)?.configurations) || [])
        )
      ),
    LIBRARY_KEY
  );
}

/** The preview strip polygon as points in the 320 × 180 preview page. */
async function previewPoints(page: Page): Promise<Array<[number, number]>> {
  const raw = (await page.locator($('preview-diagonal-banner-strip')).getAttribute('points')) ?? '';
  return raw
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number) as [number, number]);
}

const touches = (points: Array<[number, number]>, [x, y]: [number, number]) =>
  points.some(([px, py]) => Math.abs(px - x) < 0.5 && Math.abs(py - y) < 0.5);

test.describe('Diagonal banner: editor (ticket 02)', () => {
  test('steps 1–6: add, preview, validate, save, render and reopen', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.fill($('input-config-name'), 'Diagonal UAT');
    await panel.fill($('input-config-domain'), 'app.labeler.test');

    // 1. Defaults.
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'diagonal-banner');
    await expect(panel.locator($('diagonal-banner-options'))).toBeVisible();
    await expect(panel.locator($('select-diagonal-corner'))).toHaveValue('top-right');
    await expect(panel.locator($('input-diagonal-angle'))).toHaveValue('45');
    await expect(panel.locator($('input-diagonal-distance'))).toHaveValue('48');
    await expect(panel.locator($('input-diagonal-height'))).toHaveValue('32');
    await expect(panel.locator($('input-diagonal-color'))).toHaveValue('#dc2626');
    await expect(panel.locator($('input-diagonal-text-color'))).toHaveValue('#ffffff');
    await expect(panel.locator($('input-diagonal-opacity'))).toHaveValue('1');
    await expect(panel.locator($('input-diagonal-font'))).toHaveValue('sans-serif');
    await expect(panel.locator($('input-diagonal-text-size'))).toHaveValue('14');

    // 2. Preview: a strip across the top-right corner, then a bottom-left triangle.
    const preview = panel.locator($('preview-diagonal-banner'));
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('data-corner', 'top-right');
    let points = await previewPoints(panel);
    // 45° / 48px / 32px: the strip crosses the top edge and the right edge, not the corner.
    expect(points.every(([x]) => x > 160)).toBe(true);
    expect(points.some(([, y]) => Math.abs(y) < 0.5)).toBe(true);
    expect(points.some(([x]) => Math.abs(x - 320) < 0.5)).toBe(true);
    expect(touches(points, [320, 0])).toBe(false);

    await panel.selectOption($('select-diagonal-corner'), 'bottom-left');
    await panel.fill($('input-diagonal-distance'), '0');
    await expect(preview).toHaveAttribute('data-corner', 'bottom-left');
    await expect.poll(async () => touches(await previewPoints(panel), [0, 180])).toBe(true);
    points = await previewPoints(panel);
    expect(points).toHaveLength(3); // triangle

    // 3. Empty text blocks Save Action.
    await panel.click($('btn-save-action'));
    await expect(panel.locator($('error-diagonal-text'))).toHaveText('Banner text is required');
    await expect(panel.locator($('diagonal-banner-options'))).toBeVisible();
    // The editor stays open (no action saved); step 4 checks that exactly one action is stored.
    await expect(panel.locator($('btn-save-action'))).toBeVisible();

    // 4. Fill in, save the action and the configuration; check the stored JSON.
    await panel.fill($('input-diagonal-text'), 'UAT');
    await panel.fill($('input-diagonal-angle'), '30');
    await panel.fill($('input-diagonal-height'), '40');
    await panel.fill($('input-diagonal-color'), '#1565c0');
    await panel.click($('btn-save-action'));
    await expect(panel.locator($('diagonal-banner-options'))).toHaveCount(0);
    await panel.click($('btn-save-config'));
    await expect(panel.locator($('view-manage'))).toBeVisible();

    const stored = await storedConfigs(panel);
    expect(stored).toHaveLength(1);
    expect(stored[0].actions).toHaveLength(1);
    expect(stored[0].actions[0]).toMatchObject({
      type: 'diagonal-banner',
      text: 'UAT',
      corner: 'bottom-left',
      angle: 30,
      height: 40,
      distanceFromCorner: 0,
      color: '#1565c0',
    });

    // 5. A matched page shows the banner.
    const site = await context.newPage();
    await site.goto(SITE_URL);
    const indicator = site.locator($('indicator-diagonal-banner'));
    await expect(indicator).toHaveAttribute('data-corner', 'bottom-left');
    await expect(indicator).toHaveAttribute('data-angle', '30');
    await expect(indicator).toHaveText('UAT');
    await site.close();

    // 6. Reopen and edit: every field shows the saved value.
    // A configuration with one action opens that action in the editor at once.
    await panel.locator('[data-testid^="config-card-"]').click();
    await expect(panel.locator($('diagonal-banner-options'))).toBeVisible();
    await expect(panel.locator($('select-diagonal-corner'))).toHaveValue('bottom-left');
    await expect(panel.locator($('input-diagonal-text'))).toHaveValue('UAT');
    await expect(panel.locator($('input-diagonal-angle'))).toHaveValue('30');
    await expect(panel.locator($('input-diagonal-height'))).toHaveValue('40');
    await expect(panel.locator($('input-diagonal-distance'))).toHaveValue('0');
    await expect(panel.locator($('input-diagonal-color'))).toHaveValue('#1565c0');
    await expect(panel.locator($('input-diagonal-text-color'))).toHaveValue('#ffffff');
    await expect(panel.locator($('input-diagonal-opacity'))).toHaveValue('1');
    await expect(panel.locator($('input-diagonal-font'))).toHaveValue('sans-serif');
    await expect(panel.locator($('input-diagonal-text-size'))).toHaveValue('14');
  });

  test('step 7: an out-of-range angle is rejected by Save Action, while a valid angle and numeric height save cleanly', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'diagonal-valid',
        name: 'Diagonal valid',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        actions: [{ type: 'diagonal-banner', text: 'PROD', angle: 60, height: 32 }],
      },
    ]);

    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    // A configuration with one action opens that action in the editor at once.
    await panel.locator('[data-testid^="config-card-"]').click();
    await expect(panel.locator($('diagonal-banner-options'))).toBeVisible();
    await expect(panel.locator($('input-diagonal-angle'))).toHaveValue('60');
    await expect(panel.locator($('input-diagonal-height'))).toHaveValue('32');

    // Out-of-range angle (120) is rejected in v1.
    await panel.fill($('input-diagonal-angle'), '120');
    await panel.click($('btn-save-action'));
    await expect(panel.locator($('error-diagonal-options'))).toContainText('Angle must be between 0 and 90');

    // Fixing the angle lets the action and configuration save cleanly.
    await panel.fill($('input-diagonal-angle'), '60');
    await panel.click($('btn-save-action'));
    await expect(panel.locator($('error-diagonal-options'))).toHaveCount(0);
    await panel.click($('btn-save-config'));
    await expect(panel.locator($('view-manage'))).toBeVisible();

    const [config] = await storedConfigs(panel);
    expect(config.actions[0].angle).toBe(60);
    expect(config.actions[0].height).toBe(32);
  });

  test('the preview shows a prompt, not "PROD", while the banner text is empty', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'diagonal-banner');

    const input = panel.locator($('input-diagonal-text'));
    const preview = panel.locator($('preview-diagonal-banner'));
    await expect(input).toHaveValue('');
    await expect(input).toHaveAttribute('placeholder', 'e.g. PROD {{$ENV}}');
    await expect(preview).toHaveText('(Enter banner text...)');
    await expect(preview).not.toContainText('PROD');

    await input.fill('UAT');
    await expect(preview).toHaveText('UAT');

    await input.fill('');
    await expect(preview).toHaveText('(Enter banner text...)');

    await input.fill('   ');
    await expect(preview).toHaveText('(Enter banner text...)');
    await expect(preview).not.toContainText('PROD');
  });
});
