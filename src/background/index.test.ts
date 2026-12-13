import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { LIBRARY_KEY, SCHEMA_VERSION } from "../schema/values";

/**
 * The manifest already injects content.js on every page. The background worker must not run
 * `content.js` again on each tab activation when the script is already present in the tab.
 */

type Listener = (...args: unknown[]) => unknown;

const g = globalThis as unknown as Record<string, unknown>;
const savedChrome = g.chrome;

const TAB = {
  id: 7,
  url: "http://app.labeler.test/dashboard",
  groupId: -1,
  active: true,
  discarded: false,
};

const NON_MATCHING_TAB = {
  id: 8,
  url: "http://other.example.test/home",
  groupId: -1,
  active: false,
  discarded: false,
};

const DISCARDED_TAB = {
  id: 9,
  url: "http://app.labeler.test/sleeping",
  groupId: -1,
  active: false,
  discarded: true,
};

const TAB_TITLE_CONFIGS = [
  {
    id: "c1",
    name: "Prod",
    enabled: true,
    triggers: [{ type: "host", pattern: "app.labeler.test" }],
    actions: [{ type: "browser-tab", mode: "prefix", text: "[PROD]" }],
  },
];

const BANNER_ONLY_CONFIGS = [
  {
    id: "c2",
    name: "Banner Only",
    enabled: true,
    triggers: [{ type: "host", pattern: "app.labeler.test" }],
    actions: [{ type: "banner", position: "top", color: "#B71C1C", text: "PRODUCTION" }],
  },
];

let currentConfigs: unknown[] = TAB_TITLE_CONFIGS;
let currentTabs: Array<typeof TAB> = [TAB];
let activatedListeners: Listener[] = [];
let installedListeners: Listener[] = [];
let startupListeners: Listener[] = [];
let permissionsAddedListeners: Listener[] = [];
let storageGetCount = 0;
const loadedTabIds = new Set<number>();
const probeCalls: number[] = [];
const fileInjections: Array<{ target: { tabId: number }; files?: string[] }> = [];

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

describe("background: content script injection on open tabs", () => {
  beforeAll(async () => {
    g.chrome = {
      runtime: {
        onInstalled: {
          addListener: (fn: Listener) => {
            installedListeners.push(fn);
          },
        },
        onStartup: {
          addListener: (fn: Listener) => {
            startupListeners.push(fn);
          },
        },
        onMessage: { addListener: () => {} },
      },
      permissions: {
        onAdded: {
          addListener: (fn: Listener) => {
            permissionsAddedListeners.push(fn);
          },
        },
      },
      storage: {
        local: {
          get: async () => {
            storageGetCount++;
            return { [LIBRARY_KEY]: { schemaVersion: SCHEMA_VERSION, configurations: currentConfigs } };
          },
          set: async () => {},
        },
        onChanged: { addListener: () => {} },
      },
      tabs: {
        get: async (tabId: number) => currentTabs.find((t) => t.id === tabId) ?? TAB,
        query: async () => currentTabs,
        onUpdated: { addListener: () => {} },
        onActivated: {
          addListener: (fn: Listener) => {
            activatedListeners.push(fn);
          },
        },
        group: async () => 1,
        ungroup: async () => {},
      },
      tabGroups: { TAB_GROUP_ID_NONE: -1, update: async () => {} },
      scripting: {
        executeScript: async (details: { target: { tabId: number }; files?: string[]; func?: () => unknown }) => {
          if (details.files) {
            fileInjections.push(details);
            loadedTabIds.add(details.target.tabId);
            return [{ result: undefined }];
          }
          probeCalls.push(details.target.tabId);
          // Probe: report whether the isolated world already has the content script.
          return [{ result: loadedTabIds.has(details.target.tabId) }];
        },
      },
    };

    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-bg-test=1` as string);
  });

  afterAll(() => {
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
    activatedListeners = [];
    installedListeners = [];
    startupListeners = [];
    permissionsAddedListeners = [];
  });

  it("registers onActivated, onInstalled, onStartup, and permissions.onAdded listeners", () => {
    expect(activatedListeners.length).toBe(1);
    expect(installedListeners.length).toBe(1);
    expect(startupListeners.length).toBe(1);
    expect(permissionsAddedListeners.length).toBe(1);
  });

  it("does not inject content.js again when it is already present", async () => {
    currentConfigs = TAB_TITLE_CONFIGS;
    currentTabs = [TAB];
    loadedTabIds.clear();
    loadedTabIds.add(TAB.id);
    fileInjections.length = 0;

    for (let i = 0; i < 3; i++) {
      await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
      await flush();
    }

    expect(fileInjections.length).toBe(0);
  });

  it("injects content.js once when the tab does not have it yet", async () => {
    currentConfigs = TAB_TITLE_CONFIGS;
    currentTabs = [TAB];
    loadedTabIds.clear();
    fileInjections.length = 0;

    for (let i = 0; i < 3; i++) {
      await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
      await flush();
    }

    expect(fileInjections.length).toBe(1);
  });

  it("injects content.js for a banner-only winning configuration (no browser-tab action)", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [TAB];
    loadedTabIds.clear();
    fileInjections.length = 0;

    await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
    await flush();

    expect(fileInjections).toEqual([{ target: { tabId: TAB.id }, files: ["content.js"] }]);
  });

  it("does not probe or inject on a non-matching tab", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [NON_MATCHING_TAB];
    loadedTabIds.clear();
    probeCalls.length = 0;
    fileInjections.length = 0;

    await activatedListeners[0]({ tabId: NON_MATCHING_TAB.id, windowId: 1 });
    await flush();

    expect(probeCalls.length).toBe(0);
    expect(fileInjections.length).toBe(0);
  });

  it("does not probe or inject on a discarded tab", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [DISCARDED_TAB];
    loadedTabIds.clear();
    probeCalls.length = 0;
    fileInjections.length = 0;

    await activatedListeners[0]({ tabId: DISCARDED_TAB.id, windowId: 1 });
    await flush();

    expect(probeCalls.length).toBe(0);
    expect(fileInjections.length).toBe(0);
  });

  it("syncs all open tabs on runtime.onInstalled, reading storage once and injecting only matching non-discarded tabs", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [TAB, NON_MATCHING_TAB, DISCARDED_TAB];
    loadedTabIds.clear();
    fileInjections.length = 0;
    storageGetCount = 0;

    await installedListeners[0]({ reason: "install" });
    await flush();

    expect(fileInjections).toEqual([{ target: { tabId: TAB.id }, files: ["content.js"] }]);
    expect(storageGetCount).toBe(1);
  });

  it("syncs all open tabs on runtime.onStartup", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [TAB, NON_MATCHING_TAB];
    loadedTabIds.clear();
    fileInjections.length = 0;

    await startupListeners[0]();
    await flush();

    expect(fileInjections).toEqual([{ target: { tabId: TAB.id }, files: ["content.js"] }]);
  });

  it("syncs all open tabs on permissions.onAdded (e.g., Firefox Grant access)", async () => {
    currentConfigs = BANNER_ONLY_CONFIGS;
    currentTabs = [TAB, NON_MATCHING_TAB];
    loadedTabIds.clear();
    fileInjections.length = 0;

    await permissionsAddedListeners[0]({ origins: ["<all_urls>"] });
    await flush();

    expect(fileInjections).toEqual([{ target: { tabId: TAB.id }, files: ["content.js"] }]);
  });
});

describe("background: session-startup sync for disable -> re-enable", () => {
  afterAll(() => {
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
  });

  it("syncs open tabs once on a fresh session, and skips on subsequent idle wake-ups", async () => {
    const sessionData: Record<string, unknown> = {};
    const injections: number[] = [];

    const makeMockChrome = () => ({
      storage: {
        local: {
          get: async () => ({
            [LIBRARY_KEY]: { schemaVersion: SCHEMA_VERSION, configurations: BANNER_ONLY_CONFIGS },
          }),
          set: async () => {},
        },
        session: {
          get: async () => ({ ...sessionData }),
          set: async (obj: Record<string, unknown>) => {
            Object.assign(sessionData, obj);
          },
        },
        onChanged: { addListener: () => {} },
      },
      tabs: {
        get: async () => TAB,
        query: async () => [TAB, NON_MATCHING_TAB],
        onUpdated: { addListener: () => {} },
        onActivated: { addListener: () => {} },
        group: async () => 1,
        ungroup: async () => {},
      },
      tabGroups: { TAB_GROUP_ID_NONE: -1, update: async () => {} },
      scripting: {
        executeScript: async (details: { target: { tabId: number }; files?: string[] }) => {
          if (details.files) {
            injections.push(details.target.tabId);
            return [{ result: undefined }];
          }
          return [{ result: false }];
        },
      },
    });

    // Fresh session (e.g. extension re-enabled): storage.session is empty -> syncs open tabs.
    g.chrome = makeMockChrome();
    await import(/* cache-busted */ `./index.ts?labeler-bg-session=1` as string);
    await flush();
    expect(injections).toEqual([TAB.id]);

    // Simulated MV3 idle wake-up in the same session: sentinel is set -> skips duplicate syncAllTabs.
    injections.length = 0;
    g.chrome = makeMockChrome();
    await import(/* cache-busted */ `./index.ts?labeler-bg-session=2` as string);
    await flush();
    expect(injections).toEqual([]);
  });
});
