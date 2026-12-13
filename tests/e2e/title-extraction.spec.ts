import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * Page title extraction on real pages (specs/02-extract/title/spec.md §3).
 * The State Mutator sets the page title from `?title=<v>` at load. The tests change the title
 * later with `page.evaluate`, as a single-page app does (`document.title`, `<title>` text, or a
 * replaced `<title>` element).
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;
/** Spec rule 6 and the live-values scenarios: a title change shows within 3 s. */
const LIVE = { timeout: 3000 };

const GCP_PROD = 'Dashboard – Payments Prod – Google Cloud console';
const GCP_DEV = 'Dashboard – Payments Dev – Google Cloud console';
const GCP_PATTERN = '– (.+?) – Google Cloud console$';

const PROJECT = {
  type: 'title',
  capture: { pattern: GCP_PATTERN, group: 1 },
  defaultValue: 'unknown project',
  targetVariable: 'PROJECT',
};
const PAGE_TITLE = { type: 'title', defaultValue: 'untitled', targetVariable: 'PAGE_TITLE' };

function configuration(extractions: unknown[], actions: unknown[]) {
  return {
    id: 'title',
    name: 'Page title',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
    extractions,
    transformations: [],
    actions,
  };
}

const banner = (text: string) => ({ type: 'banner', position: 'top', text });
const tab = (text: string, mode = 'prefix') => ({ type: 'browser-tab', mode, text });

function titleUrl(title: string): string {
  return `${STATE}/?${new URLSearchParams([['clear', '1'], ['title', title]]).toString()}`;
}

/** Sets a marker attribute on an indicator inside the open shadow root. */
async function mark(page: Page, testId: string): Promise<void> {
  await page.evaluate((id) => {
    const root = document.getElementById('__labeler_indicator_host__')?.shadowRoot;
    root?.querySelector(`[data-testid="${id}"]`)?.setAttribute('data-e2e-mark', '1');
  }, testId);
}

/** Counts main-frame navigations from now on. */
function countNavigations(page: Page): () => number {
  let count = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) count += 1;
  });
  return () => count;
}

test.describe('Page title extraction', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
  });

  test.afterEach(() => {
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('banner shows the project name on a mock GCP page', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PROJECT], [banner('project: {{$PROJECT}}')])]);
    await page.goto(titleUrl(GCP_PROD));
    await expect(page).toHaveTitle(GCP_PROD);
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('project: Payments Prod');
  });

  test('a prefix label never reaches the extracted value', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PAGE_TITLE], [tab('[PROD]'), banner('{{$PAGE_TITLE}}')])]);
    await page.goto(titleUrl(GCP_PROD));
    await expect(page).toHaveTitle(`[PROD] ${GCP_PROD}`);
    await expect(page.getByTestId('indicator-banner-top')).toHaveText(GCP_PROD);
  });

  for (const mode of ['suffix', 'replace']) {
    test(`a ${mode} label never reaches the extracted value`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([configuration([PAGE_TITLE], [tab('[PROD]', mode), banner('{{$PAGE_TITLE}}')])]);
      await page.goto(titleUrl('Home'));
      await expect(page).toHaveTitle(mode === 'replace' ? '[PROD]' : /^Home.*\[PROD\]$/);
      await expect(page.getByTestId('indicator-banner-top')).toHaveText('Home');
    });
  }

  test('a label made from the title does not stack and settles', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PROJECT], [tab('[{{$PROJECT}}]'), banner('project: {{$PROJECT}}')])]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl(GCP_PROD));
    const expected = `[Payments Prod] ${GCP_PROD}`;
    await expect(page).toHaveTitle(expected);
    await expect(top).toHaveText('project: Payments Prod');
    await mark(page, 'indicator-banner-top');

    // Sample the title for 3 s: it must never change (no stacking, no write loop).
    const titles = await page.evaluate(async () => {
      const seen: string[] = [];
      const until = Date.now() + 3000;
      while (Date.now() < until) {
        seen.push(document.title);
        await new Promise((r) => setTimeout(r, 100));
      }
      return Array.from(new Set(seen));
    });
    expect(titles).toEqual([expected]);
    // No redraw: the page was not evaluated again with a new value.
    await expect(top).toHaveAttribute('data-e2e-mark', '1');
  });

  test('document.title change updates the banner and the tab label without a reload', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([configuration([PROJECT], [tab('[{{$PROJECT}}]'), banner('project: {{$PROJECT}}')])]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl(GCP_PROD));
    await expect(top).toHaveText('project: Payments Prod');
    await expect(page).toHaveTitle(`[Payments Prod] ${GCP_PROD}`);
    const url = page.url();
    const navigations = countNavigations(page);
    await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

    await page.evaluate((t) => {
      document.title = t;
    }, GCP_DEV);
    await expect(top).toHaveText('project: Payments Dev', LIVE);
    await expect(page).toHaveTitle(`[Payments Dev] ${GCP_DEV}`, LIVE);

    expect(page.url()).toBe(url);
    expect(navigations()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  // Code review (Gemini, finding 1): an older base brought back the title the page removed.
  test('the page clears its title under a label', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      configuration([{ ...PROJECT, defaultValue: 'unknown' }], [tab('[{{$PROJECT}}]'), banner('project: {{$PROJECT}}')]),
    ]);
    await page.goto(titleUrl(GCP_PROD));
    await expect(page).toHaveTitle(`[Payments Prod] ${GCP_PROD}`);

    await page.evaluate(() => {
      document.title = '';
    });
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('project: unknown', LIVE);
    await expect(page).toHaveTitle('[unknown]', LIVE);
    await page.waitForTimeout(3000);
    expect(await page.title()).toBe('[unknown]');
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('project: unknown');
  });

  test('<title> text change updates the banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PROJECT], [banner('project: {{$PROJECT}}')])]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl(GCP_PROD));
    await expect(top).toHaveText('project: Payments Prod');

    await page.evaluate((t) => {
      document.querySelector('title')!.textContent = t;
    }, GCP_DEV);
    await expect(top).toHaveText('project: Payments Dev', LIVE);
  });

  test('the page replaces its <title> element', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PROJECT], [tab('[{{$PROJECT}}]'), banner('project: {{$PROJECT}}')])]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl(GCP_PROD));
    await expect(top).toHaveText('project: Payments Prod');

    await page.evaluate((t) => {
      const fresh = document.createElement('title');
      fresh.textContent = t;
      document.querySelectorAll('title').forEach((el) => el.remove());
      document.head.appendChild(fresh);
    }, GCP_DEV);
    await expect(top).toHaveText('project: Payments Dev', LIVE);
    await expect(page).toHaveTitle(`[Payments Dev] ${GCP_DEV}`, LIVE);
  });

  test('a generic title gives the default until the real title comes', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      configuration(
        [{ type: 'title', capture: { pattern: '– (.+?) – Stripe' }, defaultValue: 'unknown', targetVariable: 'ACCOUNT' }],
        [banner('account: {{$ACCOUNT}}')],
      ),
    ]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl('Loading…'));
    await expect(top).toHaveText('account: unknown');

    await page.evaluate(() => {
      document.title = 'Home – Acme Inc – Stripe [Test]';
    });
    await expect(top).toHaveText('account: Acme Inc', LIVE);
  });

  test('an empty title is missing and applies the default', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PAGE_TITLE], [banner('title: {{$PAGE_TITLE}}')])]);
    await page.goto(titleUrl('   '));
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('title: untitled');
  });

  test('a title change that keeps the captured part draws nothing again', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([PROJECT], [banner('project: {{$PROJECT}}')])]);
    const top = page.getByTestId('indicator-banner-top');
    await page.goto(titleUrl(GCP_PROD));
    await expect(top).toHaveText('project: Payments Prod');
    await mark(page, 'indicator-banner-top');

    await page.evaluate(() => {
      document.title = 'IAM & Admin – Payments Prod – Google Cloud console';
    });
    await page.waitForTimeout(1500);
    await expect(top).toHaveAttribute('data-e2e-mark', '1');
    await expect(top).toHaveText('project: Payments Prod');
  });

  test('no log message contains the title', async ({ page, seedConfigurations }) => {
    const messages: string[] = [];
    page.on('console', (m) => messages.push(m.text()));
    await seedConfigurations(
      [
        configuration(
          [
            { type: 'title', capture: { pattern: '(' }, defaultValue: 'unknown', targetVariable: 'NAME' },
            PAGE_TITLE,
          ],
          [banner('{{$NAME}}')],
        ),
      ],
      { allowSemanticErrors: true },
    );
    await page.goto(titleUrl('Home – jane.doe@example.com – Acme'));
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('unknown');
    expect(messages.join('\n')).toContain('"NAME"');
    expect(messages.join('\n')).not.toContain('jane.doe@example.com');
  });
});

async function openPanel(context: BrowserContext, extensionId: string): Promise<Page> {
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/index.html`);
  return panel;
}

test.describe('Page title source in the Stage 2 editor', () => {
  test('Page title shows the pattern field and help, and no key or JSON Path field', async ({
    page,
    context,
    extensionId,
  }) => {
    const panel = await openPanel(context, extensionId);
    await panel.getByTestId('btn-header-add').click();
    await panel.getByTestId('input-config-name').fill('GCP project');
    await panel.getByTestId('input-config-domain').fill('state.labeler.test');
    await panel.getByTestId('btn-add-extraction').click();
    const source = panel.getByTestId('extraction-row-source-0');
    await expect(source.locator('option[value="title"]')).toHaveText('Page title');
    await source.selectOption('title');

    await expect(panel.getByTestId('extraction-row-pattern-0')).toBeVisible();
    await expect(panel.getByTestId('extraction-row-pattern-help-0')).toBeVisible();
    await expect(panel.getByTestId('extraction-row-title-help-0')).toHaveText(
      "Reads the page's own title, without Labeler's tab label. Use a pattern to keep a part of it.",
    );
    await expect(panel.getByTestId('extraction-row-targetVariable-0')).toBeVisible();
    await expect(panel.getByTestId('extraction-row-defaultValue-0')).toBeVisible();
    for (const field of ['storageKey', 'cookieName', 'metaName', 'metaAttribute', 'jsonPath', 'queryKey', 'hashKey']) {
      await expect(panel.getByTestId(`extraction-row-${field}-0`)).toHaveCount(0);
    }

    await panel.getByTestId('extraction-row-pattern-0').fill(GCP_PATTERN);
    await panel.getByTestId('extraction-row-targetVariable-0').fill('PROJECT');
    await panel.getByTestId('extraction-row-defaultValue-0').fill('unknown project');
    await panel.getByTestId('select-action-type').selectOption('banner');
    await panel.getByTestId('input-banner-text').fill('project: {{$PROJECT}}');
    await panel.getByTestId('btn-save-config').click();
    await expect(panel.getByTestId('view-add-config')).toHaveCount(0);

    const stored = await panel.evaluate(async (key) => {
      const res = await chrome.storage.local.get(key);
      return (res[key] as { configurations: Array<{ extractions: Record<string, unknown>[] }> }).configurations;
    }, LIBRARY_KEY);
    expect(stored[0].extractions[0]).toMatchObject({
      type: 'title',
      capture: { pattern: GCP_PATTERN },
      defaultValue: 'unknown project',
      targetVariable: 'PROJECT',
    });
    for (const key of ['key', 'attribute', 'jsonPath']) expect(stored[0].extractions[0]).not.toHaveProperty(key);

    await page.goto(titleUrl(GCP_PROD));
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('project: Payments Prod');
    await panel.close();
  });
});
