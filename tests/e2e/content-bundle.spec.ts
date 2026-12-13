import type { BrowserContext, Worker } from '@playwright/test';
import {
  test,
  expect,
  BASE_PORT,
  LIBRARY_KEY,
  SCHEMA_VERSION,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
} from './fixtures/extension';

/**
 * A smaller content script (content-script/task-02):
 * - The Public Suffix List comes from `tldts`. Deep subdomains under an unlisted TLD keep
 *   every label (the earlier `psl` package kept only one).
 * - The content script has no zod. It reads the Validated Copy that the background writes
 *   (specs/05-configuration/spec.md, requirement 8).
 */

const COPY_KEY = VALIDATED_COPY_KEY;
const DEEP_HOST_URL = `http://api.eu.app.labeler.test:${BASE_PORT}/`;
const APP_URL = `http://app.labeler.test:${BASE_PORT}/`;
const BANNER = '[data-testid="indicator-banner-top"]';

function getServiceWorker(context: BrowserContext, extensionId: string): Worker {
  const worker = context.serviceWorkers().find((w) => w.url().includes(extensionId));
  if (!worker) throw new Error('Labeler service worker not found');
  return worker;
}

const bannerConfig = (id: string, text: string) => ({
  id,
  name: `Banner ${id}`,
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  actions: [{ type: 'banner', position: 'top', color: '#1565C0', text }],
});

test.describe('Content bundle: Public Suffix List from tldts', () => {
  test('every subdomain label of a deep host under an unlisted TLD reaches the banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'deep-subdomains',
        name: 'Deep subdomains',
        triggers: [{ type: 'host', pattern: '*.labeler.test' }],
        extractions: [
          { type: 'domain', part: 'tld', targetVariable: 'TLD' },
          { type: 'domain', part: 'domain', targetVariable: 'DOMAIN' },
          { type: 'subdomain', index: 1, targetVariable: 'S1' },
          { type: 'subdomain', index: 2, targetVariable: 'S2', defaultValue: 'missing' },
          { type: 'subdomain', index: 3, targetVariable: 'S3', defaultValue: 'missing' },
        ],
        actions: [
          { type: 'banner', position: 'top', color: '#2E7D32', text: '{{$S3}} / {{$S2}} / {{$S1}} on {{$DOMAIN}}.{{$TLD}}' },
        ],
      },
    ]);
    await page.goto(DEEP_HOST_URL);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator(BANNER)).toContainText('api / eu / app on labeler.test');
  });
});

test.describe('Content bundle: the validated copy', () => {
  test('the background writes the schema output and skips invalid items', async ({ context, extensionId, seedConfigurations }) => {
    await seedConfigurations(
      [
        bannerConfig('valid-one', 'ONE'),
        { id: 'invalid-no-name' }, // name is required: the schema rejects it
        bannerConfig('valid-two', 'TWO'),
      ],
      { allowInvalid: true },
    );
    const worker = getServiceWorker(context, extensionId);
    const stored = await worker.evaluate(
      async ({ libraryKey, copyKey }) => chrome.storage.local.get([libraryKey, copyKey]),
      { libraryKey: LIBRARY_KEY, copyKey: COPY_KEY },
    );

    const copy = stored[COPY_KEY] as { version: number; configurations: Array<Record<string, unknown>> };
    expect(copy.version).toBe(VALIDATED_COPY_VERSION);
    expect(copy.configurations.map((c) => c.id)).toEqual(['valid-one', 'valid-two']);
    expect(copy.configurations[0]).toEqual(bannerConfig('valid-one', 'ONE'));
    // The source library keeps the invalid item untouched.
    const library = stored[LIBRARY_KEY] as { schemaVersion: number; configurations: unknown[] };
    expect(library.schemaVersion).toBe(SCHEMA_VERSION);
    expect(library.configurations.length).toBe(3);
  });

  test('the page follows a configuration change through the copy', async ({ page, seedConfigurations }) => {
    await seedConfigurations([bannerConfig('live', 'BEFORE')]);
    await page.goto(APP_URL);
    await expect(page.locator(BANNER)).toContainText('BEFORE');

    await seedConfigurations([bannerConfig('live', 'AFTER')]);
    await expect(page.locator(BANNER)).toContainText('AFTER');
  });

  test('a direct write to library (no publish message) reaches the copy and the page', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([bannerConfig('direct', 'SEEDED')]);
    await page.goto(APP_URL);
    await expect(page.locator(BANNER)).toContainText('SEEDED');

    // As a sync or a test runner would write it: only the storage change wakes the background.
    const worker = getServiceWorker(context, extensionId);
    await worker.evaluate(
      async ({ libraryKey, schemaVersion, cfg }) =>
        chrome.storage.local.set({ [libraryKey]: { schemaVersion, configurations: [cfg] } }),
      { libraryKey: LIBRARY_KEY, schemaVersion: SCHEMA_VERSION, cfg: bannerConfig('direct', 'WRITTEN DIRECTLY') },
    );
    await expect(page.locator(BANNER)).toContainText('WRITTEN DIRECTLY');
    await expect
      .poll(() => worker.evaluate(async (key) => JSON.stringify((await chrome.storage.local.get(key))[key]), COPY_KEY))
      .toContain('WRITTEN DIRECTLY');
  });

  test('storage.local.clear() removes the indicator', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([bannerConfig('cleared', 'CLEAR ME')]);
    await page.goto(APP_URL);
    await expect(page.locator(BANNER)).toContainText('CLEAR ME');

    const worker = getServiceWorker(context, extensionId);
    await worker.evaluate(async () => chrome.storage.local.clear());
    await expect(page.locator(BANNER)).toHaveCount(0);
    // The background publishes an empty copy again.
    await expect
      .poll(() => worker.evaluate(async (key) => (await chrome.storage.local.get(key))[key], COPY_KEY))
      .toEqual({ version: VALIDATED_COPY_VERSION, configurations: [] });
  });

  test('a missing copy is rebuilt when a page asks for it', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([bannerConfig('rebuilt', 'REBUILT')]);
    const worker = getServiceWorker(context, extensionId);
    // Removing the copy is not a source change, so nothing rebuilds it until a page asks.
    await worker.evaluate(async (key) => chrome.storage.local.remove(key), COPY_KEY);
    expect(await worker.evaluate(async (key) => (await chrome.storage.local.get(key))[key], COPY_KEY)).toBeUndefined();

    await page.goto(APP_URL);
    await expect(page.locator(BANNER)).toContainText('REBUILT');
    const copy = await worker.evaluate(async (key) => (await chrome.storage.local.get(key))[key], COPY_KEY);
    expect((copy as { version: number }).version).toBe(VALIDATED_COPY_VERSION);
  });

  test('a copy in another format version is replaced', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([bannerConfig('current', 'CURRENT FORMAT')]);
    const worker = getServiceWorker(context, extensionId);
    await worker.evaluate(
      async (key) => chrome.storage.local.set({ [key]: { version: 0, configurations: [{ id: 'old', triggers: 'not-an-array' }] } }),
      COPY_KEY
    );

    await page.goto(APP_URL);
    await expect(page.locator(BANNER)).toContainText('CURRENT FORMAT');
  });

  test('a malformed item in the copy is skipped and the page keeps working', async ({ page, context, extensionId, seedConfigurations }) => {
    await seedConfigurations([]);
    const worker = getServiceWorker(context, extensionId);
    // Written directly: the background never rewrites the copy for a change to the copy itself.
    await worker.evaluate(
      async ({ key, version, valid }) =>
        chrome.storage.local.set({ [key]: { version, configurations: [42, { id: 'bad', actions: 'x' }, valid] } }),
      { key: COPY_KEY, version: VALIDATED_COPY_VERSION, valid: bannerConfig('still-works', 'STILL WORKS') }
    );
    const warnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') warnings.push(msg.text());
    });

    await page.goto(APP_URL);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator(BANNER)).toContainText('STILL WORKS');
    await expect.poll(() => warnings.filter((w) => w.includes('Skipped a malformed item')).length).toBe(2);
  });
});
