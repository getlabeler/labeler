import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * YouTube Studio recipe on a URL-only fixture (workspace tasks/site-data/youtube.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host. Fixture: tests/mock-sites/site-youtube-studio.
 */
const STUDIO = `http://studio.labeler.test:${BASE_PORT}`;
const BRAND = 'UCaaaaaaaaaaaaaaaaaaaaaa';
const PERSONAL = 'UCbbbbbbbbbbbbbbbbbbbbbb';
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'youtube-studio-channel',
  name: 'YouTube Studio: which channel',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'studio.labeler.test' }],
  extractions: [
    { type: 'url', part: 'pathname', capture: { pattern: '^/channel/(UC[A-Za-z0-9_-]{22})', group: 1 }, targetVariable: 'CHANNEL_ID' },
  ],
  transformations: [
    { id: 'ch', operation: 'lookup', sourceVariable: 'CHANNEL_ID', targetVariable: 'CHANNEL', map: { UCaaaaaaaaaaaaaaaaaaaaaa: 'Brand channel', UCbbbbbbbbbbbbbbbbbbbbbb: 'Personal' }, default: 'Unknown channel' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#FF0000', textColor: '#FFFFFF', text: 'STUDIO · {{$CHANNEL}}', predicate: "$CHANNEL == 'Brand channel'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$CHANNEL}}] ', predicate: 'defined $CHANNEL_ID' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');

test.describe('Site fixture: YouTube Studio', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page, seedConfigurations }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
    await seedConfigurations([RULE]);
  });

  test.afterEach(() => {
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('/ redirects to the default channel: brand banner and tab prefix', async ({ page }) => {
    await page.goto(`${STUDIO}/`);
    await expect(page).toHaveURL(`${STUDIO}/channel/${BRAND}`);
    await expect(banner(page)).toHaveText('STUDIO · Brand channel');
    await expect(page).toHaveTitle('[Brand channel] Channel dashboard - YouTube Studio');
  });

  test('client-side navigation between channels and tabs updates the label', async ({ page }) => {
    await page.goto(`${STUDIO}/channel/${BRAND}/videos`);
    await expect(page).toHaveTitle('[Brand channel] Channel content - YouTube Studio');
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-channel-personal').click();
    await expect(page).toHaveURL(`${STUDIO}/channel/${PERSONAL}/videos`);
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('[Personal] Channel content - YouTube Studio', LIVE);

    await page.getByTestId('btn-channel-other').click();
    await expect(page).toHaveTitle('[Unknown channel] Channel content - YouTube Studio', LIVE);

    await page.getByTestId('btn-channel-brand').click();
    await page.getByTestId('nav-analytics').click();
    await expect(banner(page)).toHaveText('STUDIO · Brand channel', LIVE);
    await expect(page).toHaveTitle('[Brand channel] Channel analytics - YouTube Studio', LIVE);

    await page.goBack();
    await page.goBack();
    await expect(page).toHaveURL(`${STUDIO}/channel/UCcccccccccccccccccccccc/videos`);
    await expect(page).toHaveTitle('[Unknown channel] Channel content - YouTube Studio', LIVE);
    await expect(banner(page)).toHaveCount(0, LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('a page outside a channel shows nothing', async ({ page }) => {
    await page.goto(`${STUDIO}/channel/${BRAND}`);
    await expect(banner(page)).toBeVisible();
    await page.getByTestId('nav-help').click();
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('Help - YouTube Studio', LIVE);
  });
});
