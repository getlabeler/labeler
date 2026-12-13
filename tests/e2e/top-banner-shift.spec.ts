import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * specs/04-action/banners/top-banner/spec.md §1.2-1.4: a top banner shifts the whole page down
 * by its height (default "push-content"), fixed app headers move below it, "fixed-overlay" opts
 * out, and teardown restores the original layout.
 *
 * The CSS stress site has a 50px header fixed at top:0 and body padding-top:60px.
 */

const SITE_URL = `http://stress.labeler.test:${BASE_PORT}/`;

function bannerConfig(action: Record<string, unknown> = {}) {
  return {
    id: 'top-banner-shift',
    name: 'Top banner shift',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'stress.labeler.test' }],
    actions: [{ type: 'banner', position: 'top', text: 'PRODUCTION', color: '#D32F2F', height: 28, ...action }],
  };
}

async function top(page: Page, selector: string): Promise<number> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`No bounding box for ${selector}`);
  return box.y;
}

async function bannerBottom(page: Page): Promise<number> {
  const box = await page.locator('[data-testid="indicator-banner-top"]').boundingBox();
  if (!box) throw new Error('Top banner has no bounding box');
  return box.y + box.height;
}

test.describe('Top banner: page shift', () => {
  test('shifts content and the fixed header below the banner by default', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig()]);
    await page.goto(SITE_URL);
    // Make the page tall enough to scroll.
    await page.evaluate(() => {
      const spacer = document.createElement('div');
      spacer.style.height = '3000px';
      document.body.appendChild(spacer);
    });

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    const bottom = await bannerBottom(page);
    expect(bottom).toBeCloseTo(28, 0);

    await expect.poll(() => top(page, '.fixed-header')).toBeGreaterThanOrEqual(bottom - 0.5);
    expect(await top(page, '.overflow-container')).toBeGreaterThanOrEqual(bottom + 50);

    await page.mouse.wheel(0, 800);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(await bannerBottom(page)).toBeCloseTo(bottom, 0);
    expect(await top(page, '.fixed-header')).toBeGreaterThanOrEqual(bottom - 0.5);
  });

  test('a header added later by the page also moves below the banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig()]);
    await page.goto(SITE_URL);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toBeVisible();

    await page.evaluate(() => {
      const late = document.createElement('div');
      late.id = 'late-header';
      late.style.cssText = 'position:fixed;top:0;left:0;right:0;height:20px;background:#333';
      document.body.appendChild(late);
    });
    const bottom = await bannerBottom(page);
    await expect.poll(() => top(page, '#late-header')).toBeGreaterThanOrEqual(bottom - 0.5);
  });

  test('fixed-overlay mode does not shift the page', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig({ positionMode: 'fixed-overlay' })]);
    await page.goto(SITE_URL);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toBeVisible();

    expect(await top(page, '.fixed-header')).toBe(0);
    expect(await page.evaluate(() => getComputedStyle(document.body).paddingTop)).toBe('60px');
  });

  test('textSize sets the rendered font-size on the banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig({ textSize: 18 })]);
    await page.goto(SITE_URL);
    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toHaveCSS('font-size', '18px');
  });

  test('teardown restores the original layout and inline styles', async ({ page, seedConfigurations }) => {
    await seedConfigurations([]);
    await page.goto(SITE_URL);
    await page.evaluate(() => document.body.style.setProperty('padding-top', '70px'));
    const contentTopBefore = await top(page, '.overflow-container');

    await seedConfigurations([bannerConfig()]);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toBeVisible();
    await expect.poll(() => top(page, '.fixed-header')).toBeGreaterThan(0);
    expect(await top(page, '.overflow-container')).toBeGreaterThan(contentTopBefore);

    await seedConfigurations([]);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);
    await expect.poll(() => top(page, '.fixed-header')).toBe(0);
    expect(await top(page, '.overflow-container')).toBe(contentTopBefore);
    expect(await page.evaluate(() => document.body.style.getPropertyValue('padding-top'))).toBe('70px');
    expect(await page.evaluate(() => document.body.style.getPropertyPriority('padding-top'))).toBe('');
  });
  test('a class change that pins or unpins a header is followed', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig()]);
    await page.goto(SITE_URL);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toBeVisible();
    const bottom = await bannerBottom(page);

    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.pin { position: fixed; top: 0; left: 0; right: 0; height: 20px; }';
      document.head.appendChild(style);
      const wrap = document.createElement('div');
      wrap.id = 'wrap';
      const nav = document.createElement('div');
      nav.id = 'nav';
      nav.textContent = 'nav';
      wrap.appendChild(nav);
      document.body.appendChild(wrap);
    });
    // The page pins the header by a class change on the header itself.
    await page.evaluate(() => document.getElementById('nav')!.classList.add('pin'));
    await expect.poll(() => top(page, '#nav')).toBeGreaterThanOrEqual(bottom - 0.5);

    // Unpinning restores the inline top, so the in-flow element is not offset.
    await page.evaluate(() => document.getElementById('nav')!.classList.remove('pin'));
    await expect
      .poll(() => page.evaluate(() => document.getElementById('nav')!.style.getPropertyValue('top')))
      .toBe('');
  });

  test('mixed modes: only push-content banners shift the page', async ({ page, seedConfigurations }) => {
    const config = bannerConfig();
    config.actions = [
      { type: 'banner', position: 'top', text: 'OVERLAY', color: '#333', height: 20, positionMode: 'fixed-overlay' },
      { type: 'banner', position: 'top', text: 'PUSH', color: '#D32F2F', height: 28 },
    ] as typeof config.actions;
    await seedConfigurations([config]);
    await page.goto(SITE_URL);

    const banners = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banners).toHaveCount(2);
    const push = await banners.filter({ hasText: 'PUSH' }).boundingBox();
    const overlay = await banners.filter({ hasText: 'OVERLAY' }).boundingBox();
    if (!push || !overlay) throw new Error('Banners have no bounding box');
    expect(push.y).toBe(0);
    expect(overlay.y).toBeCloseTo(push.height, 0);
    await expect.poll(() => top(page, '.fixed-header')).toBeCloseTo(push.height, 0);
  });
});
