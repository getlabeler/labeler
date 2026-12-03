import type { BrowserContext, Page, Worker } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * UI clean-up found while taking the store screenshots:
 * - matching tabs share one Labeler tab group (specs/04-action/tab-title/spec.md §1.6)
 * - action previews fill in Tab Context values (specs/06-user-interface/tab-context/spec.md rule 10)
 * - the diagonal banner preview shows the whole text inside the strip (diagonal-banner spec §1.10)
 */

const $ = (id: string) => `[data-testid="${id}"]`;
const SITE_URL = `http://app.labeler.test:${BASE_PORT}/`;

function getServiceWorker(context: BrowserContext, extensionId: string): Worker {
  const worker = context.serviceWorkers().find((w) => w.url().includes(extensionId));
  if (!worker) throw new Error('Labeler service worker not found');
  return worker;
}

/** Group ID and window ID of every tab whose URL matches `pattern`. */
async function tabsMatching(worker: Worker, pattern: string) {
  return worker.evaluate(
    async (p) => (await chrome.tabs.query({ url: p })).map((t) => ({ id: t.id, groupId: t.groupId, windowId: t.windowId })),
    pattern
  );
}

test.describe('Tab groups: one group per label', () => {
  test('two matching tabs in one window share one Labeler group', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'prod-group',
        name: 'Prod',
        enabled: true,
        triggers: [{ type: 'domain', match: 'app.labeler.test' }],
        actions: [{ type: 'tab', text: 'PROD', mode: 'prefix', color: '#ef4444', groupTab: true }],
      },
    ]);

    await page.goto(SITE_URL);
    const worker = getServiceWorker(context, extensionId);
    const pattern = `http://app.labeler.test:${BASE_PORT}/*`;
    await expect.poll(async () => (await tabsMatching(worker, pattern))[0]?.groupId ?? -1).toBeGreaterThan(-1);
    const [first] = await tabsMatching(worker, pattern);

    // Open the second tab in the same window as the first, the way a user does with Ctrl+T.
    await worker.evaluate(
      async ({ url, windowId }) => {
        await chrome.tabs.create({ url, windowId, active: false });
      },
      { url: `${SITE_URL}?second=1`, windowId: first.windowId }
    );

    await expect
      .poll(async () => {
        const tabs = await tabsMatching(worker, pattern);
        return tabs.length === 2 && tabs.every((t) => t.groupId === first.groupId);
      })
      .toBe(true);
    const group = await worker.evaluate(async (id) => chrome.tabGroups.get(id), first.groupId);
    expect(group.title).toBe('PROD');
    expect(group.color).toBe('red');
  });
});

test.describe('Action previews use Tab Context values', () => {
  test('the banner preview fills in {{$ROLE}} and the text field keeps the token', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(
      `http://state.labeler.test:${BASE_PORT}/?clear=1&local.role=admin`
    );
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click($('btn-header-add'));
    await panel.fill($('input-config-name'), 'Role banner');
    await panel.fill($('input-config-domain'), 'state.labeler.test');
    await panel.click($('btn-add-extraction'));
    await panel.locator($('extraction-row-source-0')).selectOption('localStorage');
    await panel.fill($('extraction-row-storageKey-0'), 'role');
    await panel.fill($('extraction-row-targetVariable-0'), 'ROLE');

    await panel.locator($('select-action-type')).selectOption('banner');
    await panel.fill($('input-banner-text'), 'Signed in as {{$ROLE}} on staging');

    await expect(panel.locator($('preview-banner'))).toHaveText('Signed in as admin on staging');
    await expect(panel.locator($('input-banner-text'))).toHaveValue('Signed in as {{$ROLE}} on staging');

    // A token the Tab Context cannot fill stays as typed.
    await panel.fill($('input-banner-text'), 'Role {{$ROLE}} on {{hostname}}');
    await expect(panel.locator($('preview-banner'))).toHaveText('Role admin on {{hostname}}');
    await panel.close();
  });
});

/**
 * True when all four corners of the text box lie inside the strip, measured by the browser
 * itself on the rendered SVG (the text is drawn in the strip's coordinate space).
 */
async function diagonalTextFits(panel: Page): Promise<{ fits: boolean; detail: string }> {
  return panel.evaluate((testId) => {
    const svg = document.querySelector(`[data-testid="${testId}"]`) as SVGSVGElement | null;
    const strip = document.querySelector(`[data-testid="${testId}-strip"]`) as SVGPolygonElement | null;
    const text = svg?.querySelector('text') as SVGTextElement | null;
    if (!svg || !strip || !text) return { fits: false, detail: 'preview, strip or text not found' };
    const box = text.getBBox();
    const matrix = text.transform.baseVal.consolidate()?.matrix ?? svg.createSVGMatrix();
    const corners = [
      [box.x, box.y],
      [box.x + box.width, box.y],
      [box.x, box.y + box.height],
      [box.x + box.width, box.y + box.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
    const outside = corners.filter((p) => !strip.isPointInFill(p));
    // A clip-path is drawn in the user space of its element, transform included. A clip on
    // the rotated <text> itself turns with the text and cuts off the ends of the word.
    const rotatedClip = Array.from(svg.querySelectorAll('[clip-path]')).some(
      (el) => el.hasAttribute('transform')
    );
    if (rotatedClip) return { fits: false, detail: 'a clipped element in the preview has a transform' };
    return {
      fits: outside.length === 0,
      detail: `text "${text.textContent}" ${box.width.toFixed(1)}×${box.height.toFixed(1)}, ${outside.length} corner(s) outside the strip`,
    };
  }, 'preview-diagonal-banner');
}

test.describe('Diagonal banner preview', () => {
  test('shows the whole word inside the strip with the default settings', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click($('btn-header-manage'));
    await panel.click($('btn-header-add'));
    await panel.click($('btn-add-action'));
    await panel.selectOption($('select-action-type'), 'diagonal_banner');

    for (const text of ['STAGING', 'PROD', 'UAT']) {
      await panel.fill($('input-diagonal-text'), text);
      await expect(panel.locator(`${$('preview-diagonal-banner')} text`)).toHaveText(text);
      const result = await diagonalTextFits(panel);
      expect(result.fits, result.detail).toBe(true);
    }
  });
});

/**
 * A full-height app shell (`.app { min-height: 100vh }`) served by Playwright itself, so the
 * test controls the layout exactly. `?late=1` mounts the shell 400 ms after load, like an SPA.
 */
const SHELL_URL = `http://shell.labeler.test:${BASE_PORT}/`;
const SHELL_HTML = `<!doctype html><html><head><title>Shell</title><style>
  html, body { margin: 0; }
  .app { display: grid; grid-template-columns: 200px 1fr; min-height: 100vh; }
  nav { background: #0f172a; } main { padding: 24px; }
</style></head><body><script>
  const mount = () => {
    const app = document.createElement('div');
    app.className = 'app';
    app.id = 'app';
    app.innerHTML = '<nav></nav><main><h1>Dashboard</h1></main>';
    document.body.appendChild(app);
  };
  if (location.search.includes('late=1')) setTimeout(mount, 400); else mount();
</script></body></html>`;

const SHELL_CONFIG = {
  id: 'shell-banner',
  name: 'Shell banner',
  enabled: true,
  triggers: [{ type: 'domain', match: 'shell.labeler.test' }],
  actions: [{ type: 'banner', position: 'top', content: 'PRODUCTION', color: '#dc2626', bannerSize: '28px' }],
};

async function scrollOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
}

test.describe('Top banner on a full-height app shell', () => {
  test.beforeEach(async ({ context }) => {
    await context.route(`${SHELL_URL}**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: SHELL_HTML })
    );
  });

  for (const [label, url] of [
    ['shell present at load', SHELL_URL],
    ['shell mounted after the banner', `${SHELL_URL}?late=1`],
  ] as const) {
    test(`the shift adds no scrollbar (${label}) and teardown restores the shell`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([SHELL_CONFIG]);
      await page.goto(url);
      await expect(page.locator('#app')).toBeAttached();
      await expect(page.locator('#__labeler_indicator_host__')).toBeAttached();
      await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingTop))).toBeGreaterThan(0);

      await expect.poll(() => scrollOverflow(page)).toBeLessThanOrEqual(0);
      expect(await page.locator('#app').evaluate((el) => (el as HTMLElement).style.minHeight)).toContain('100vh');

      // Teardown: the banner goes away and the shell gets its own (empty) inline min-height back.
      await seedConfigurations([{ ...SHELL_CONFIG, enabled: false }]);
      await expect.poll(() => page.evaluate(() => document.body.style.paddingTop)).toBe('');
      expect(await page.locator('#app').evaluate((el) => (el as HTMLElement).style.minHeight)).toBe('');
      expect(await scrollOverflow(page)).toBeLessThanOrEqual(0);
    });
  }
});
