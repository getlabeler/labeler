import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/extension';

/**
 * One dropdown style in the side panel: the action menu and the open list of every
 * native <select> use the --menu-* tokens of src/index.css (src/menu-style.test.ts checks
 * the CSS rules). These tests check the rendered result in the real side panel.
 */

const ITEM_PROPS = ['paddingTop', 'paddingLeft', 'fontSize', 'fontWeight', 'borderTopLeftRadius'] as const;

const openEditView = async (page: Page, extensionId: string) => {
  await page.goto(`chrome-extension://${extensionId}/index.html`);
  await page.click('[data-testid="btn-header-manage"]');
  await page.click('[data-testid^="config-card-"]');
  await expect(page.locator('[data-testid="view-add-config"]')).toBeVisible();
};

const seed = [
  {
    id: 'config-dropdown-style',
    name: 'Dropdown Style',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'app.labeler.test' }],
    extractions: [],
    transformations: [],
    // Two actions: with only one, the edit view opens its editor and the card has no menu.
    actions: [
      { type: 'banner', position: 'top', color: '#b91c1c', content: 'ONE' },
      { type: 'banner', position: 'bottom', color: '#2563eb', content: 'TWO' },
    ],
  },
];

/** The computed --menu-* tokens, resolved to real values on the side panel root. */
const menuTokens = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText =
      'background: var(--menu-bg); border: 1px solid var(--menu-border); border-radius: var(--menu-radius); padding: var(--menu-padding)';
    document.body.appendChild(probe);
    const c = getComputedStyle(probe);
    const tokens = {
      background: c.backgroundColor,
      border: c.borderTopColor,
      radius: c.borderTopLeftRadius,
      padding: c.paddingTop,
    };
    probe.remove();
    return tokens;
  });

test.describe('Dropdown menu style', () => {
  test('the action menu uses the shared menu tokens', async ({ context, extensionId, seedConfigurations }) => {
    await seedConfigurations(seed);
    const page = await context.newPage();
    await openEditView(page, extensionId);
    const tokens = await menuTokens(page);

    await page.locator('[data-testid="btn-action-menu-0"]').hover();
    const dropdown = page.locator('.ellipsis-menu-dropdown');
    await expect(dropdown).toBeVisible();
    await expect(dropdown).toHaveCSS('background-color', tokens.background);
    await expect(dropdown).toHaveCSS('border-top-color', tokens.border);
    await expect(dropdown).toHaveCSS('border-top-left-radius', tokens.radius);
    await expect(dropdown).toHaveCSS('padding-top', tokens.padding);
    await expect(page.locator('[data-testid="btn-edit-action-0"]')).toHaveCSS('font-size', '12px');
  });

  test('native selects open a list in the same style as the action menu', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations(seed);
    const page = await context.newPage();
    await openEditView(page, extensionId);

    const supported = await page.evaluate(() => CSS.supports('appearance', 'base-select'));
    test.skip(
      !supported,
      'This Chromium has no customizable select (needs Chrome 135+); the native list is shown. Upgrade @playwright/test to run this test.',
    );

    // Item metrics of the action menu.
    await page.locator('[data-testid="btn-action-menu-0"]').hover();
    const menuItem = await page.locator('[data-testid="btn-edit-action-0"]').evaluate(
      (el, props) => Object.fromEntries(props.map((p) => [p, getComputedStyle(el)[p]])),
      [...ITEM_PROPS],
    );
    await page.locator('[data-testid="input-config-name"]').hover();
    await expect(page.locator('.ellipsis-menu-dropdown')).toHaveCount(0);

    // Open the action type select and compare its list with the menu.
    await page.click('[data-testid="btn-add-action"]');
    const select = page.locator('[data-testid="select-action-type"]');
    await expect(select).toHaveCSS('appearance', 'base-select');
    await select.click();
    await expect.poll(() => select.evaluate((el) => el.matches(':open'))).toBe(true);

    const tokens = await menuTokens(page);
    const picker = await select.evaluate((el) => {
      const c = getComputedStyle(el, '::picker(select)');
      return { background: c.backgroundColor, radius: c.borderTopLeftRadius, padding: c.paddingTop };
    });
    expect(picker).toEqual({ background: tokens.background, radius: tokens.radius, padding: tokens.padding });

    const option = await select.locator('option').first().evaluate(
      (el, props) => Object.fromEntries(props.map((p) => [p, getComputedStyle(el)[p]])),
      [...ITEM_PROPS],
    );
    expect(option).toEqual(menuItem);

    // Picking an option still works and closes the list.
    await select.locator('option[value="tab_title"]').click();
    await expect(select).toHaveValue('tab_title');
    await expect.poll(() => select.evaluate((el) => el.matches(':open'))).toBe(false);
  });
});
