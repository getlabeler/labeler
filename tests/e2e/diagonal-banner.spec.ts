import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * specs/04-action/diagonal-banner/spec.md, ticket tasks/diagonal-banner/01-render-diagonal-banner.md.
 * Each test is one validation step of that ticket, in the same order.
 *
 * The shape is checked on real pixels: the test takes a screenshot and samples points that
 * the formula `d ≤ x·sin θ + y·cos θ ≤ d + h` puts inside or outside the strip. The text
 * color equals the strip color in those tests, so text never changes a sampled pixel.
 */

const SITE_URL = `http://app.labeler.test:${BASE_PORT}/`;
const CORNERS_URL = `http://app.labeler.test:${BASE_PORT}/corners.html`;
const OTHER_URL = `http://spa.labeler.test:${BASE_PORT}/`;

const GREEN = '#00c853';
const GREEN_RGB: RGB = [0, 200, 83];
const BLUE = '#2962ff';
const BLUE_RGB: RGB = [41, 98, 255];

type RGB = [number, number, number];
type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
const CORNERS: Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

const banner = (page: Page) => page.locator('[data-testid="indicator-diagonal-banner"]');

function config(actions: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  return {
    id: 'diagonal-banner-config',
    name: 'Diagonal banner',
    enabled: true,
    triggers: [{ type: 'domain', match: 'app.labeler.test' }],
    actions,
    ...extra,
  };
}

/** A diagonal banner whose text has the strip color, for pixel tests. */
function solid(action: Record<string, unknown>) {
  return { type: 'diagonal_banner', content: 'X', color: GREEN, textColor: GREEN, ...action };
}

/** Screen point for a corner-local point (x from the vertical edge, y from the horizontal edge). */
function at(page: Page, corner: Corner, x: number, y: number): [number, number] {
  const vp = page.viewportSize()!;
  return [corner.endsWith('right') ? vp.width - 1 - x : x, corner.startsWith('bottom') ? vp.height - 1 - y : y];
}

/** Reads the screen color at each point from a screenshot. */
async function pixels(page: Page, points: Array<[number, number]>): Promise<RGB[]> {
  const png = await page.screenshot();
  return page.evaluate(
    async ({ b64, pts }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return pts.map(([x, y]) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)));
    },
    { b64: png.toString('base64'), pts: points }
  ) as Promise<RGB[]>;
}

function isColor(actual: RGB, expected: RGB) {
  return actual.every((v, i) => Math.abs(v - expected[i]) <= 8);
}

async function expectCovered(page: Page, covered: Array<[number, number]>, uncovered: Array<[number, number]>, rgb = GREEN_RGB) {
  const colors = await pixels(page, [...covered, ...uncovered]);
  covered.forEach((p, i) => expect(isColor(colors[i], rgb), `covered ${p} was ${colors[i]}`).toBe(true));
  uncovered.forEach((p, i) => {
    const c = colors[covered.length + i];
    expect(isColor(c, rgb), `uncovered ${p} was ${c}`).toBe(false);
  });
}

/** Collects console warnings from the page, including the content script. */
function collectWarnings(page: Page) {
  const warnings: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'warning') warnings.push(msg.text());
  });
  return warnings;
}

/** CSS rotation of an element in degrees, from its computed transform matrix. */
async function rotation(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
  });
}

async function h1Box(page: Page) {
  const box = await page.locator('h1').boundingBox();
  if (!box) throw new Error('No h1');
  return box;
}

test.describe('Diagonal banner: render from JSON (ticket 01)', () => {
  test('1. defaults: top-right, 45°, red strip with white text', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([{ type: 'diagonal_banner', content: 'PROD' }])]);
    await page.goto(SITE_URL);

    await expect(banner(page)).toHaveAttribute('data-corner', 'top-right');
    await expect(banner(page)).toHaveAttribute('data-angle', '45');
    await expect(banner(page)).toHaveText('PROD');
    await expect(banner(page)).toHaveCSS('background-color', 'rgb(220, 38, 38)');
    await expect(banner(page)).toHaveCSS('color', 'rgb(255, 255, 255)');
  });

  for (const corner of CORNERS) {
    test(`2. ${corner}: the strip touches both edges at that corner`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([config([solid({ corner })])]);
      await page.goto(SITE_URL);
      await expect(banner(page)).toHaveAttribute('data-corner', corner);
      // Defaults 45° / 48px / 32px: on each edge the strip covers 67.9px–113.1px from the corner.
      await expectCovered(page, [at(page, corner, 90, 1), at(page, corner, 1, 90)], [at(page, corner, 1, 1)]);
    });
  }

  test('3. distance 0 draws a triangle with legs of 56.6px', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([solid({ corner: 'top-left', angle: 45, height: '40px', distanceFromCorner: '0px' })])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    await expectCovered(page, [[1, 1], [52, 1], [1, 52], [20, 20]], [[59, 1], [1, 59], [32, 32]]);
  });

  test('4. distance 48 leaves the corner uncovered; the strip covers 48px–80px', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([solid({ corner: 'top-right', angle: 45, height: '32px', distanceFromCorner: '48px' })])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    // Perpendicular distance from the corner = (x + y) / √2.
    await expectCovered(
      page,
      [at(page, 'top-right', 36, 36) /* 50.9px */, at(page, 'top-right', 55, 55) /* 77.8px */],
      [at(page, 'top-right', 1, 1), at(page, 'top-right', 32, 32) /* 45.3px */, at(page, 'top-right', 59, 59) /* 83.4px */]
    );
  });

  test('5. angle 0 is a full-width strip and the page does not move', async ({ page, seedConfigurations }) => {
    await seedConfigurations([]);
    await page.goto(SITE_URL);
    const before = await h1Box(page);

    await seedConfigurations([config([solid({ corner: 'top-left', angle: 0, height: '28px', distanceFromCorner: '0px' })])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    const vp = page.viewportSize()!;
    await expectCovered(page, [[1, 1], [vp.width - 2, 26], [vp.width / 2, 14]], [[vp.width / 2, 31]]);
    expect(await h1Box(page)).toEqual(before);
  });

  test('6. angle 90 is a full-height strip on the right edge', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([solid({ corner: 'bottom-right', angle: 90, height: '28px', distanceFromCorner: '0px' })])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    const vp = page.viewportSize()!;
    await expectCovered(page, [[vp.width - 2, 1], [vp.width - 26, vp.height - 2], [vp.width - 14, vp.height / 2]], [[vp.width - 31, vp.height / 2]]);
  });

  test('7. angle 120 is drawn as 90, warned, and stored unchanged', async ({ page, seedConfigurations, openExtensionPage }) => {
    const warnings = collectWarnings(page);
    await seedConfigurations([config([{ type: 'diagonal_banner', content: 'X', angle: 120 }])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toHaveAttribute('data-angle', '90');
    await expect.poll(() => warnings.some((w) => w.includes('angle 120'))).toBe(true);

    const ext = await openExtensionPage('index.html');
    const stored = await ext.evaluate<number>(
      `new Promise((r) => chrome.storage.local.get('configurations', (d) => r(d.configurations[0].actions[0].angle)))`
    );
    expect(stored).toBe(120);
  });

  test('8. negative distance draws the step 3 triangle and warns', async ({ page, seedConfigurations }) => {
    const warnings = collectWarnings(page);
    await seedConfigurations([config([solid({ corner: 'top-left', angle: 45, height: '40px', distanceFromCorner: '-10px' })])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    await expectCovered(page, [[1, 1], [52, 1], [1, 52], [20, 20]], [[59, 1], [1, 59], [32, 32]]);
    await expect.poll(() => warnings.some((w) => w.includes('distanceFromCorner'))).toBe(true);
  });

  test('9. text is interpolated', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      config([{ type: 'diagonal_banner', corner: 'bottom-right', content: 'PROD {{$REGION}}' }], {
        extractions: [{ type: 'query', paramKey: 'region', targetVariable: 'REGION' }],
      }),
    ]);
    await page.goto(`${SITE_URL}?region=us-east-1`);
    await expect(banner(page)).toHaveText('PROD us-east-1');
  });

  const expectedRotation: Record<Corner, number> = { 'top-left': -90, 'bottom-right': -90, 'top-right': 90, 'bottom-left': 90 };
  for (const corner of CORNERS) {
    test(`10. ${corner} at 90°: text rotation ${expectedRotation[corner]}°`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([config([{ type: 'diagonal_banner', content: 'TEXT', corner, angle: 90 }])]);
      await page.goto(SITE_URL);
      await expect(banner(page)).toBeVisible();
      expect(await rotation(page, '[data-testid="indicator-diagonal-banner"] .labeler-diagonal-text')).toBe(expectedRotation[corner]);
    });
  }

  test('11. long text stays on one line with an ellipsis', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      config([{ type: 'diagonal_banner', content: 'PRODUCTION ENVIRONMENT – HANDLE WITH CARE', height: '20px', distanceFromCorner: '0px' }]),
    ]);
    await page.goto(SITE_URL);
    const text = banner(page).locator('.labeler-diagonal-text');
    await expect(text).toHaveCSS('text-overflow', 'ellipsis');
    await expect(text).toHaveCSS('white-space', 'nowrap');
    const overflow = await text.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(overflow).toBe(true);
  });

  test('12. clicks pass through to the page and the layout stays the same', async ({ page, seedConfigurations }) => {
    await seedConfigurations([]);
    await page.goto(CORNERS_URL);
    const before = await h1Box(page);

    await seedConfigurations([config([solid({ corner: 'top-right' })])]);
    await page.goto(CORNERS_URL);
    await expect(banner(page)).toBeVisible();
    const [x, y] = at(page, 'top-right', 60, 30); // inside the strip and on the top-right button
    await expectCovered(page, [[x, y]], []);
    await page.mouse.click(x, y);
    await expect(page.locator('[data-testid="click-log"]')).toHaveText('top-right');
    await expect(banner(page)).toHaveCSS('pointer-events', 'none');
    expect(await h1Box(page)).toEqual(before);
  });

  test('13. a push-content top banner does not move the diagonal banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      config([
        { type: 'banner', position: 'top', content: 'TOP', color: BLUE, textColor: BLUE, height: '28px' },
        solid({ corner: 'top-right', angle: 0, height: '20px', distanceFromCorner: '0px' }),
      ]),
    ]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toBeVisible();
    const box = await banner(page).boundingBox();
    expect(box?.y).toBe(0);

    const vp = page.viewportSize()!;
    // The diagonal banner is drawn over the top banner at y 0–20, the top banner shows below it.
    await expectCovered(page, [[vp.width / 3, 2]], []);
    await expectCovered(page, [[vp.width / 3, 24]], [], BLUE_RGB);

    const order = await page.evaluate(() => {
      const root = document.getElementById('__labeler_indicator_host__')!.shadowRoot!;
      return Array.from(root.querySelector('.labeler-container')!.children).map((el) => el.getAttribute('data-testid'));
    });
    expect(order).toEqual(['indicator-banner-top', 'indicator-diagonal-banner']);
  });

  test('14. two banners in one corner layer in array order with no offset', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      config([
        { type: 'diagonal_banner', content: 'A', corner: 'top-right', color: GREEN, textColor: GREEN },
        { type: 'diagonal_banner', content: 'B', corner: 'top-right', color: BLUE, textColor: BLUE },
      ]),
    ]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toHaveCount(2);
    await expect(banner(page).nth(0)).toHaveText('A');
    await expect(banner(page).nth(1)).toHaveText('B');
    const clips = await banner(page).evaluateAll((els) => els.map((el) => (el as HTMLElement).style.clipPath));
    expect(clips[0]).toBe(clips[1]);
    await expectCovered(page, [at(page, 'top-right', 45, 45)], [], BLUE_RGB);
  });

  test('15. teardown on a false predicate and on a non-matching URL', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      config([{ type: 'diagonal_banner', content: 'ADMIN', predicate: "$ROLE == 'admin'" }], {
        extractions: [{ type: 'query', paramKey: 'role', targetVariable: 'ROLE' }],
      }),
    ]);
    await page.goto(`${SITE_URL}?role=admin`);
    await expect(banner(page)).toBeVisible();

    await page.goto(`${SITE_URL}?role=viewer`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(banner(page)).toHaveCount(0);

    await page.goto(`${SITE_URL}?role=admin`);
    await expect(banner(page)).toBeVisible();
    await page.goto(OTHER_URL);
    await expect(page.locator('body')).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
  });

  test('16. pulse and flash are ignored', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([{ type: 'diagonal_banner', content: 'X', pulse: true, flash: true }])]);
    await page.goto(SITE_URL);
    await expect(banner(page)).toBeVisible();
    await expect(banner(page)).toHaveCSS('animation-name', 'none');
    await expect(banner(page)).not.toHaveClass(/is-pulsing|is-flashing/);
  });

  test('17. a corner badge with style "ribbon" renders as a pill', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config([{ type: 'corner_badge', content: 'UAT', style: 'ribbon' }])]);
    await page.goto(SITE_URL);
    const badge = page.locator('[data-testid="indicator-corner-badge"]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText('UAT');
    await expect(badge).toHaveCSS('transform', 'none');
    await expect(page.locator('[data-testid="indicator-diagonal-banner"]')).toHaveCount(0);
  });
});
