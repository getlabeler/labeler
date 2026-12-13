/* eslint-disable */
import { test as base, chromium, firefox, type BrowserContext, type Page } from '@playwright/test';
import { withExtension } from 'playwright-webextext';
import net from 'node:net';
import { FirefoxExtensionDebugger } from './firefox-rdp';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  LIBRARY_KEY,
  SCHEMA_VERSION,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
} from '../../../src/schema/values';
import { parseConfigurationItem } from '../../../src/schema/parse';
import { validateBundle } from '../../../src/schema/validate';
import type { Configuration } from '../../../src/schema/configuration';

export { LIBRARY_KEY, SCHEMA_VERSION, VALIDATED_COPY_KEY, VALIDATED_COPY_VERSION };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Browser that a Playwright project runs. Set per project in playwright.config.ts. */
export type BrowserTarget = 'chromium' | 'msedge' | 'firefox';

/** Must match browser_specific_settings.gecko.id in manifest/firefox.json. */
export const FIREFOX_ADDON_ID = 'labeler@getlabeler.com';
/**
 * Test host names that Firefox resolves to localhost (`network.dns.localDomains`).
 * Firefox has no `--host-resolver-rules`, so every host a Firefox test opens must be here.
 */
const FIREFOX_LOCAL_DOMAINS = [
  'app.labeler.test',
  'mpa.labeler.test',
  'www.labeler.test',
  'spa.labeler.test',
  'state.labeler.test',
  'stress.labeler.test',
  'console.labeler.test',
  'x.labeler.test',
];

export type ExtensionPageDriver = {
  /** Evaluates a JavaScript expression in the page; promises are awaited. Result must be JSON. */
  evaluate<T>(expression: string): Promise<T>;
};

const firefoxDebuggers = new WeakMap<BrowserContext, FirefoxExtensionDebugger>();

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

export type ExtensionTestOptions = {
  browserTarget: BrowserTarget;
};

export type ExtensionTestFixtures = {
  context: BrowserContext;
  /** Chromium: the extension ID. Firefox: the moz-extension UUID. */
  extensionId: string;
  /** `chrome-extension://<id>` or `moz-extension://<uuid>`, with no trailing slash. */
  extensionOrigin: string;
  /**
   * Opens an extension page (for example `index.html`, the side panel page) and returns a
   * browser-neutral driver. Use it in specs that run on Firefox: Playwright cannot drive
   * moz-extension pages, so Firefox evaluates through the remote debugging protocol.
   */
  openExtensionPage: (pagePath: string) => Promise<ExtensionPageDriver>;
  /** Firefox only: runs code in Labeler's extension contexts. */
  firefoxExtension: FirefoxExtensionDebugger;
  page: Page;
  seedConfigurations: (
    configs: unknown[],
    options?: { allowInvalid?: boolean; allowSemanticErrors?: boolean }
  ) => Promise<void>;
  currentTab: CurrentTabHarness;
};

/**
 * TEST-ONLY "current tab" mechanism.
 *
 * In production the Current Tab View follows the active tab of the window that hosts
 * the side panel. Tests open the side panel as a normal tab (index.html), so the active
 * tab of its own window is the panel itself. To choose the "current tab":
 *
 * 1. `currentTab.openWindow(url)` opens the target page in a SEPARATE browser window.
 * 2. `currentTab.openSidePanel(windowId)` opens `index.html?currentTabWindow=<windowId>`.
 *    The `currentTabWindow` query parameter (src/services/current-tab.ts,
 *    `currentTabWindowFromSearch`) makes the view follow the active tab of that window
 *    instead of its own. Nothing else changes: the real chrome.tabs listeners run, so
 *    tab switches (`openTab`, `activate`) and SPA navigation in the target window update
 *    the view as they would in the real side panel.
 */
export type CurrentTabHarness = {
  openWindow: (url: string) => Promise<{ page: Page; windowId: number; tabId: number }>;
  openTab: (windowId: number, url: string) => Promise<{ page: Page; tabId: number }>;
  activate: (tabId: number) => Promise<void>;
  openSidePanel: (windowId?: number) => Promise<Page>;
};

export const test = base.extend<ExtensionTestFixtures & ExtensionTestOptions>({
  browserTarget: ['chromium', { option: true }],

  context: async ({ browserTarget }, use, testInfo) => {
    const buildDir = browserTarget === 'firefox' ? 'firefox' : 'chrome';
    const pathToExtension = path.resolve(__dirname, '../../../build', buildDir);

    if (!fs.existsSync(path.join(pathToExtension, 'manifest.json'))) {
      throw new Error(
        `Extension build not found at ${pathToExtension}. Run 'bun run build' first.`
      );
    }

    const userDataDir = path.resolve('/tmp', 'labeler-user-data-' + Date.now() + '-' + Math.random().toString(36).substring(7));

    let context: BrowserContext;
    try {
      if (browserTarget === 'firefox') {
        // playwright-webextext installs the add-on as a temporary add-on over the Firefox
        // remote debugging protocol, and grants its host permissions before launch.
        const debuggerPort = await freePort();
        context = await withExtension(firefox, pathToExtension).launchPersistentContext(userDataDir, {
          headless: true,
          args: ['--start-debugger-server', String(debuggerPort)],
          firefoxUserPrefs: {
            'network.dns.localDomains': FIREFOX_LOCAL_DOMAINS.join(','),
            // Lets the harness grant host access the way the user does (parent-process code).
            'devtools.chrome.enabled': true,
          },
        });
        try {
          firefoxDebuggers.set(context, await FirefoxExtensionDebugger.attach(debuggerPort, FIREFOX_ADDON_ID));
        } catch (error) {
          await context.close();
          throw error;
        }
      } else {
        try {
          context = await chromium.launchPersistentContext(userDataDir, {
            channel: browserTarget,
            args: [
              '--headless=new',
              `--disable-extensions-except=${pathToExtension}`,
              `--load-extension=${pathToExtension}`,
              '--no-sandbox',
              '--remote-debugging-port=0',
              '--host-resolver-rules=MAP *.test 127.0.0.1, MAP *.internal 127.0.0.1, MAP *.local 127.0.0.1',
              // Edge waits up to 5 s on close for SmartScreen checks of loaded pages.
              // It does not affect the extension, so turn it off to keep Edge as fast as Chromium.
              ...(browserTarget === 'msedge' ? ['--disable-features=msSmartScreenProtection'] : []),
            ],
          });
        } catch (error) {
          // Edge is optional: report the test as skipped where it is not installed.
          if (browserTarget === 'msedge' && /msedge|distribution|executable/i.test(String(error))) {
            testInfo.skip(true, 'Microsoft Edge is not installed');
          }
          throw error;
        }
      }
    } catch (error) {
      // No browser to close: remove the profile here, then report the failure (or skip).
      fs.rmSync(userDataDir, { recursive: true, force: true });
      throw error;
    }

    await use(context);
    firefoxDebuggers.get(context)?.close();
    await context.close();
    await new Promise((resolve) => setTimeout(resolve, 200));
    fs.rmSync(userDataDir, { recursive: true, force: true });
  },

  firefoxExtension: async ({ context, browserTarget }, use) => {
    const dbg = firefoxDebuggers.get(context);
    if (browserTarget !== 'firefox' || !dbg) throw new Error('firefoxExtension is only available on Firefox');
    await use(dbg);
  },

  extensionId: async ({ context, browserTarget }, use) => {
    if (browserTarget === 'firefox') {
      // Firefox runs the background as an event page, not a service worker.
      await use(await firefoxDebuggers.get(context)!.background<string>('location.host'));
      return;
    }
    // For MV3 background service workers
    let background = context.serviceWorkers()[0];
    if (!background) {
      const startTime = Date.now();
      while (!background && Date.now() - startTime < 5000) {
        background = context.serviceWorkers()[0];
        if (background) break;
        await Promise.race([
          context.waitForEvent('serviceworker', { timeout: 200 }).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 100)),
        ]);
        background = context.serviceWorkers()[0];
      }
    }

    if (!background) {
      throw new Error('Service worker failed to initialize within 5s');
    }

    const extensionId = background.url().split('/')[2];
    await use(extensionId);
  },

  extensionOrigin: async ({ extensionId, browserTarget }, use) => {
    const scheme = browserTarget === 'firefox' ? 'moz-extension' : 'chrome-extension';
    await use(`${scheme}://${extensionId}`);
  },

  openExtensionPage: async ({ context, browserTarget, extensionOrigin }, use) => {
    await use(async (pagePath) => {
      if (browserTarget === 'firefox') return firefoxDebuggers.get(context)!.openPage(`/${pagePath}`);
      const page = await context.newPage();
      await page.goto(`${extensionOrigin}/${pagePath}`);
      return { evaluate: <T>(expression: string) => page.evaluate(expression) as Promise<T> };
    });
  },

  page: async ({ context }, use) => {
    const page = context.pages()[0] || (await context.newPage());
    await use(page);
  },

  seedConfigurations: async ({ context, extensionOrigin, browserTarget }, use) => {
    const assertPublishedCopy = (
      published: { version?: number; configurations?: Array<{ id?: unknown }> } | null | undefined,
      expectedIds: unknown[],
      contextLabel: string,
    ) => {
      if (!published || published.version !== VALIDATED_COPY_VERSION || !Array.isArray(published.configurations)) {
        throw new Error(
          `Published validated copy (${VALIDATED_COPY_KEY}) was missing or wrong version after ${contextLabel}: ${JSON.stringify(published)}`
        );
      }
      const publishedIds = published.configurations.map((c) => c.id);
      if (JSON.stringify(publishedIds) !== JSON.stringify(expectedIds)) {
        throw new Error(
          `Published validated copy IDs ${JSON.stringify(publishedIds)} did not match seeded IDs ${JSON.stringify(expectedIds)}`
        );
      }
    };

    const seeder = async (
      configs: unknown[],
      options?: { allowInvalid?: boolean; allowSemanticErrors?: boolean }
    ) => {
      const allowInvalid = options?.allowInvalid === true;
      const allowSemanticErrors = options?.allowSemanticErrors === true;
      if (!allowInvalid) {
        const parsedConfigs: Configuration[] = [];
        configs.forEach((config, index) => {
          const parsed = parseConfigurationItem(config);
          if (!parsed.ok) {
            const id =
              config && typeof config === 'object' && 'id' in config
                ? (config as { id?: unknown }).id
                : undefined;
            throw new Error(
              `Invalid seeded configuration at index ${index} (id=${JSON.stringify(id)}): ${parsed.error}`
            );
          }
          parsedConfigs.push(parsed.config);
        });
        if (!allowSemanticErrors) {
          const semantic = validateBundle(parsedConfigs);
          if (!semantic.ok) {
            const details = semantic.errors
              .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
              .join('; ');
            throw new Error(`Seeded configurations failed Layer 2 validation: ${details}`);
          }
        }
      }

      const envelope = { schemaVersion: SCHEMA_VERSION, configurations: configs };
      const expectedIds = configs.map((c) =>
        c && typeof c === 'object' && 'id' in c ? (c as { id?: unknown }).id : undefined
      );

      // Content scripts read the background's validated copy (specs/05-configuration/spec.md,
      // requirement 8), so the seeder returns only after that copy is written. Otherwise a
      // "no indicator" check could pass before the configurations reach the page.
      if (browserTarget === 'firefox') {
        // This runs inside the background page, which cannot message itself: wait for a copy
        // change that holds the seeded ids. An unchanged copy fires no change, and a seed with
        // invalid items never matches: the time limit covers both.
        const published = await firefoxDebuggers.get(context)!.background<{
          version?: number;
          configurations?: Array<{ id?: unknown }>;
        } | null>(
          `new Promise((resolve) => {
            const copyKey = ${JSON.stringify(VALIDATED_COPY_KEY)};
            const expectedVersion = ${JSON.stringify(VALIDATED_COPY_VERSION)};
            const expectedIdsJson = ${JSON.stringify(JSON.stringify(expectedIds))};
            const matches = (copy) => !!copy && copy.version === expectedVersion && JSON.stringify((copy.configurations || []).map((c) => c.id)) === expectedIdsJson;
            const done = (value) => { chrome.storage.onChanged.removeListener(listener); clearTimeout(timer); resolve(value ?? null); };
            const listener = (changes, area) => {
              if (area === 'local' && changes[copyKey] && matches(changes[copyKey].newValue)) {
                done(changes[copyKey].newValue);
              }
            };
            chrome.storage.onChanged.addListener(listener);
            const timer = setTimeout(() => {
              chrome.storage.local.get(copyKey).then((res) => done(res[copyKey]), () => done(null));
            }, 3000);
            // Only a change after this write counts: the old copy can hold the same ids.
            chrome.storage.local.set({ [${JSON.stringify(LIBRARY_KEY)}]: ${JSON.stringify(envelope)} });
          })`
        );
        if (!allowInvalid) {
          assertPublishedCopy(published, expectedIds, 'Firefox seeding');
        }
        return;
      }

      // Seed configurations into chrome.storage.local via an extension page
      const page = await context.newPage();
      await page.goto(`${extensionOrigin}/index.html`);
      const published = await page.evaluate(
        async ({ libraryKey, validatedCopyKey, payload }) => {
          await chrome.storage.local.set({ [libraryKey]: payload });
          // Answers after the publish that covers this write has finished.
          await chrome.runtime.sendMessage({ type: 'labeler:publish-configurations' });
          const stored = await chrome.storage.local.get(validatedCopyKey);
          return stored[validatedCopyKey] as
            | { version?: number; configurations?: Array<{ id?: unknown }> }
            | undefined;
        },
        { libraryKey: LIBRARY_KEY, validatedCopyKey: VALIDATED_COPY_KEY, payload: envelope }
      );
      await page.close();

      if (!allowInvalid) {
        assertPublishedCopy(published, expectedIds, 'seeding');
      }
    };
    await use(seeder);
  },

  currentTab: async ({ context, extensionOrigin, browserTarget }, use) => {
    if (browserTarget === 'firefox') throw new Error('The currentTab harness needs Playwright-driven extension pages (Chromium only)');
    const panelUrl = `${extensionOrigin}/index.html`;
    let helper: Page | undefined;
    // An extension page that stays open to call chrome.windows / chrome.tabs.
    const api = async () => {
      if (!helper || helper.isClosed()) {
        helper = await context.newPage();
        await helper.goto(panelUrl);
      }
      return helper;
    };
    const waitForPage = async (url: string, create: () => Promise<number[]>) => {
      // Nothing else opens pages meanwhile, so the next page event is the new tab.
      const pagePromise = context.waitForEvent('page');
      const ids = await create();
      const page = await pagePromise;
      await page.waitForURL((u) => u.href.startsWith(url));
      await page.waitForLoadState('domcontentloaded');
      return { page, ids };
    };

    const harness: CurrentTabHarness = {
      openWindow: async (url) => {
        const h = await api();
        const { page, ids } = await waitForPage(url, () =>
          h.evaluate(
            (u) =>
              new Promise<number[]>((resolve) =>
                chrome.windows.create({ url: u, focused: false }, (w) => resolve([w!.id!, w!.tabs![0].id!]))
              ),
            url
          )
        );
        return { page, windowId: ids[0], tabId: ids[1] };
      },
      openTab: async (windowId, url) => {
        const h = await api();
        const { page, ids } = await waitForPage(url, () =>
          h.evaluate(
            ([w, u]) =>
              new Promise<number[]>((resolve) =>
                chrome.tabs.create({ windowId: w as number, url: u as string, active: true }, (t) => resolve([t.id!]))
              ),
            [windowId, url] as const
          )
        );
        return { page, tabId: ids[0] };
      },
      activate: async (tabId) => {
        const h = await api();
        await h.evaluate(
          (id) => new Promise<void>((resolve) => chrome.tabs.update(id, { active: true }, () => resolve())),
          tabId
        );
      },
      openSidePanel: async (windowId) => {
        const panel = await context.newPage();
        await panel.goto(windowId === undefined ? panelUrl : `${panelUrl}?currentTabWindow=${windowId}`);
        return panel;
      },
    };
    await use(harness);
  },
});

export const BASE_PORT = process.env.MOCK_BASE_PORT || '4100';

export { expect } from '@playwright/test';
