import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * specs/04-action/diagonal-banner/spec.md §1.11 and specs/06-user-interface/multiple-actions,
 * ticket tasks/diagonal-banner/03-action-card-diagonal-banner.md. Steps 1–7 run as one flow on
 * one configuration, in the order of the ticket's validation steps; step 8 is separate.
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

const pickMenuItem = async (page: Page, item: 'edit' | 'clone' | 'toggle' | 'delete', index: number) => {
  await page.click($(`btn-action-menu-${index}`));
  await page.click($(`btn-${item}-action-${index}`));
};

async function openConfig(page: Page) {
  await page.locator('[data-testid^="config-card-"]').click();
  await expect(page.locator($('view-add-config'))).toBeVisible();
}

async function saveConfig(page: Page) {
  await page.click($('btn-save-config'));
  await expect(page.locator($('view-manage'))).toBeVisible();
}

/** Polygon points of the diagonal strip in a 48 × 36 thumbnail. */
async function thumbnailPoints(page: Page, index: number): Promise<Array<[number, number]>> {
  const raw = (await page.locator(`${$(`action-thumbnail-${index}`)} polygon`).getAttribute('points')) ?? '';
  return raw
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number) as [number, number]);
}

test.describe('Diagonal banner: action card (ticket 03)', () => {
  test('steps 1–7: label, summary, thumbnail, clone, disable, reorder, delete', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'diagonal-card',
        name: 'Diagonal card',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page-border', color: '#00ff00', width: 4 },
          { type: 'diagonal-banner', corner: 'top-right', angle: 45, text: 'PROD', height: 30, distanceFromCorner: 20 },
        ],
      },
    ]);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await openConfig(panel);

    // 1. Type label and default color.
    await expect(panel.locator($('action-type-badge-1'))).toHaveText('Diagonal Banner');
    await expect(panel.locator($('action-swatch-1'))).toContainText(/#dc2626/i);

    // 2. Summary.
    await expect(panel.locator($('action-summary-1'))).toHaveText("Diagonal banner (top-right, 45°): 'PROD'");

    // 3. Thumbnail: hidden from screen readers, a strip in the top-right corner.
    const thumb = panel.locator($('action-thumbnail-1'));
    await expect(thumb).toHaveAttribute('aria-hidden', 'true');
    const points = await thumbnailPoints(panel, 1);
    expect(points.length).toBeGreaterThanOrEqual(3);
    expect(points.every(([x, y]) => x > 24 && y < 18)).toBe(true);

    // 4. Clone keeps every diagonal field.
    await pickMenuItem(panel, 'clone', 1);
    await expect(panel.locator('[data-testid^="action-item-"]')).toHaveCount(3);
    await expect(panel.locator($('action-type-badge-2'))).toHaveText('Diagonal Banner');
    await expect(panel.locator($('action-summary-2'))).toHaveText("Diagonal banner (top-right, 45°): 'PROD'");
    await saveConfig(panel);
    let [config] = await storedConfigs(panel);
    expect(config.actions).toHaveLength(3);
    for (const key of ['angle', 'height', 'distanceFromCorner', 'corner', 'text']) {
      expect(config.actions[2][key]).toEqual(config.actions[1][key]);
    }

    // 5. Disable the clone: one banner on the page.
    await openConfig(panel);
    await pickMenuItem(panel, 'toggle', 2);
    await expect(panel.locator($('action-disabled-2'))).toBeVisible();
    await saveConfig(panel);
    const site = await context.newPage();
    await site.goto(SITE_URL);
    await expect(site.locator($('indicator-diagonal-banner'))).toHaveCount(1);
    await site.close();

    // 6. Reorder the diagonal banner to position 0.
    await openConfig(panel);
    await panel.click($('action-drag-handle-1'));
    await panel.click($('btn-move-up-action-1'));
    await panel.keyboard.press('Enter');
    await expect(panel.locator($('action-type-badge-0'))).toHaveText('Diagonal Banner');
    await saveConfig(panel);
    [config] = await storedConfigs(panel);
    expect(config.actions[0].type).toBe('diagonal-banner');

    // 7. Delete it; the remaining diagonal card keeps a correct summary.
    await openConfig(panel);
    await pickMenuItem(panel, 'delete', 0);
    await expect(panel.locator('[data-testid^="action-item-"]')).toHaveCount(2);
    await expect(panel.locator($('action-type-badge-1'))).toHaveText('Diagonal Banner');
    await expect(panel.locator($('action-summary-1'))).toHaveText("Diagonal banner (top-right, 45°): 'PROD'");
  });

  test('step 8: a corner badge card looks the same after the chip rename', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'corner-card',
        name: 'Corner card',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page-border', color: '#00ff00' },
          { type: 'corner-badge', corner: 'bottom-left', text: 'UAT' },
        ],
      },
    ]);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await expect(panel.locator('.action-chip-badge--corner-badge')).toHaveCount(1);
    await openConfig(panel);

    await expect(panel.locator($('action-type-badge-1'))).toHaveText('Corner Badge');
    const thumb = panel.locator($('action-thumbnail-1'));
    await expect(thumb).toHaveClass(/action-thumbnail-corner-badge/);
    // The badge sits in the bottom-left corner of the 48 × 36 page.
    const badge = thumb.locator('rect[rx="2"]').first();
    await expect(badge).toHaveAttribute('x', '4');
    await expect(badge).toHaveAttribute('y', '24');
  });
});
