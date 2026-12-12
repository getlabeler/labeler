import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * specs/04-action/corner-badges/spec.md: a corner_badge action pins its badge to the
 * configured corner. CLAUDE.md rule 4 / specs/04-action/spec.md §3: non-interactive
 * overlays must let clicks pass through to the page.
 *
 * corners.html has a fixed button under each viewport corner. A click at the badge
 * centre must reach the button for that corner.
 */

const SITE_URL = `http://app.labeler.test:${BASE_PORT}/corners.html`;

type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
const CORNERS: Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

// Max distance (px) from the anchored viewport edges.
const EDGE_TOLERANCE = 40;

function badgeConfig(action: Record<string, unknown>) {
  return {
    id: 'corner-badge-config',
    name: 'Corner badge',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
    actions: [{ type: 'corner-badge', text: 'UAT', color: '#F57C00', textColor: '#FFFFFF', ...action }],
  };
}

test.describe('Corner Badge Action: corner anchoring and click-through', () => {
  for (const corner of CORNERS) {
    test(`anchors the badge to ${corner} and lets clicks reach the page control under it`, async ({
      page,
      seedConfigurations,
    }) => {
      await seedConfigurations([badgeConfig({ corner })]);

      await page.goto(SITE_URL);
      await expect(page.locator('h1')).toHaveText('Corner Controls');

      const badge = page.locator('[data-testid="indicator-corner-badge"]');
      await expect(badge).toBeVisible();
      await expect(badge).toHaveText('UAT');
      await expect(badge).toHaveCSS('color', 'rgb(255, 255, 255)');

      const viewport = page.viewportSize();
      if (!viewport) throw new Error('No viewport size');
      const box = await badge.boundingBox();
      if (!box) throw new Error('Badge has no bounding box');

      const [vertical, horizontal] = corner.split('-');
      if (vertical === 'top') {
        expect(box.y).toBeLessThanOrEqual(EDGE_TOLERANCE);
      } else {
        expect(viewport.height - (box.y + box.height)).toBeLessThanOrEqual(EDGE_TOLERANCE);
      }
      if (horizontal === 'left') {
        expect(box.x).toBeLessThanOrEqual(EDGE_TOLERANCE);
      } else {
        expect(viewport.width - (box.x + box.width)).toBeLessThanOrEqual(EDGE_TOLERANCE);
      }

      // Click-through: a click at the badge centre must reach the page control below.
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator('[data-testid="click-log"]')).toHaveText(corner);
    });
  }

  test('defaults to green (#2e7d32) background when color is omitted', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'corner-badge-default-color',
        name: 'Corner badge default color',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        actions: [{ type: 'corner-badge', text: 'UAT', corner: 'bottom-left' }],
      },
    ]);

    await page.goto(SITE_URL);
    const badge = page.locator('[data-testid="indicator-corner-badge"]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveCSS('background-color', 'rgb(46, 125, 50)');

    const viewport = page.viewportSize();
    if (!viewport) throw new Error('No viewport size');
    const box = await badge.boundingBox();
    if (!box) throw new Error('Badge has no bounding box');

    expect(box.x).toBeLessThanOrEqual(EDGE_TOLERANCE);
    expect(viewport.height - (box.y + box.height)).toBeLessThanOrEqual(EDGE_TOLERANCE);
  });

  test('defaults to top-right when no corner is configured', async ({ page, seedConfigurations }) => {
    await seedConfigurations([badgeConfig({})]);

    await page.goto(SITE_URL);
    const badge = page.locator('[data-testid="indicator-corner-badge"]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute('data-corner', 'top-right');

    const viewport = page.viewportSize();
    if (!viewport) throw new Error('No viewport size');
    const box = await badge.boundingBox();
    if (!box) throw new Error('Badge has no bounding box');

    expect(box.y).toBeLessThanOrEqual(EDGE_TOLERANCE);
    expect(viewport.width - (box.x + box.width)).toBeLessThanOrEqual(EDGE_TOLERANCE);
  });
});

/**
 * specs/04-action/corner-badges/spec.md §1.6: while Badge Text is empty, the editor
 * preview shows a prompt, never the sample value "LIVE DB".
 */
test.describe('Corner Badge Action: editor preview', () => {
  test('shows a prompt until the user types badge text', async ({ context, extensionId }) => {
    const $ = (id: string) => `[data-testid="${id}"]`;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'corner-badge');

    const input = panel.locator($('input-badge-text'));
    const preview = panel.locator($('preview-corner-badge'));
    await expect(input).toHaveValue('');
    await expect(input).toHaveAttribute('placeholder', 'e.g. LIVE DB');
    await expect(preview).toHaveText('(Enter badge text...)');
    await expect(preview).not.toContainText('LIVE DB');

    await input.fill('UAT');
    await expect(preview).toHaveText('UAT');

    await input.fill('');
    await expect(preview).toHaveText('(Enter badge text...)');

    await input.fill('   ');
    await expect(preview).toHaveText('(Enter badge text...)');
  });

  /** specs/04-action/corner-badges/spec.md §1.7: empty or whitespace-only Badge Text blocks Save Action. */
  test('empty or whitespace-only badge text blocks Save Action', async ({ context, extensionId }) => {
    const $ = (id: string) => `[data-testid="${id}"]`;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.fill($('input-config-name'), 'Badge required');
    await panel.fill($('input-config-domain'), 'app.labeler.test');
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'corner-badge');

    const input = panel.locator($('input-badge-text'));
    const error = panel.locator($('error-badge-text'));
    const options = panel.locator($('corner-badge-options'));

    for (const text of ['', '   ']) {
      await input.fill(text);
      await expect(error).toHaveCount(0);
      await panel.click($('btn-save-action'));
      await expect(error).toHaveText('Badge text is required');
      // The editor stays open: the action is not saved.
      await expect(options).toBeVisible();
      await expect(panel.locator($('btn-save-action'))).toBeVisible();
    }

    // Save Configuration with the open, invalid action is blocked too: nothing is stored.
    // Type and clear first, so the error that follows comes from Save Configuration itself.
    await input.fill('UAT');
    await input.fill('');
    await expect(error).toHaveCount(0);
    await panel.click($('btn-save-config'));
    await expect(error).toHaveText('Badge text is required');
    await expect(panel.locator($('error-config-general'))).toHaveText(
      'Fix the open action before you save: Badge text is required'
    );
    await expect(options).toBeVisible();
    await expect(panel.locator($('view-manage'))).toHaveCount(0);
    const before = await panel.evaluate(
      (key) =>
        new Promise<unknown[]>((resolve) =>
          chrome.storage.local.get(key, (r) =>
            resolve(((r[key] as { configurations?: unknown[] } | undefined)?.configurations) || [])
          )
        ),
      LIBRARY_KEY
    );
    expect(before).toHaveLength(0);

    // Typed text clears the error and saves.
    await input.fill('UAT');
    await expect(error).toHaveCount(0);
    await panel.click($('btn-save-action'));
    await expect(options).toHaveCount(0);
    await panel.click($('btn-save-config'));
    await expect(panel.locator($('view-manage'))).toBeVisible();
    const stored = await panel.evaluate(
      (key) =>
        new Promise<Array<{ actions: Array<Record<string, unknown>> }>>((resolve) =>
          chrome.storage.local.get(key, (r) =>
            resolve(
              ((r[key] as { configurations?: Array<{ actions: Array<Record<string, unknown>> }> } | undefined)
                ?.configurations) || []
            )
          )
        ),
      LIBRARY_KEY
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].actions).toHaveLength(1);
    expect(stored[0].actions[0]).toMatchObject({ type: 'corner-badge', text: 'UAT' });
  });

  /** specs/04-action/corner-badges/spec.md §1.7: the first blocked Save Configuration also marks empty Badge Text. */
  test('Save Configuration with an empty name shows the badge text error at the same time', async ({
    context,
    extensionId,
  }) => {
    const $ = (id: string) => `[data-testid="${id}"]`;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'corner-badge');

    await panel.click($('btn-save-config'));
    await expect(panel.locator($('error-config-name'))).toBeVisible();
    await expect(panel.locator($('error-badge-text'))).toHaveText('Badge text is required');
    await expect(panel.locator($('view-manage'))).toHaveCount(0);

    // Typing badge text clears its error.
    await panel.fill($('input-badge-text'), 'UAT');
    await expect(panel.locator($('error-badge-text'))).toHaveCount(0);
  });
});
