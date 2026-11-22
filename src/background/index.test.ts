import { describe, it, expect, beforeAll, afterAll } from "bun:test";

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
};

const CONFIGS = [
  {
    id: "c1",
    name: "Prod",
    isActive: true,
    triggers: [{ type: "domain", pattern: "app.labeler.test" }],
    actions: [{ type: "tab_title", mode: "prefix", text: "[PROD]" }],
  },
];

let activatedListeners: Listener[] = [];
let contentLoaded = false;
const fileInjections: unknown[] = [];

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

describe("background: content script injection on tab activation", () => {
  beforeAll(async () => {
    g.chrome = {
      storage: {
        local: { get: async () => ({ configurations: CONFIGS }) },
        onChanged: { addListener: () => {} },
      },
      tabs: {
        get: async () => TAB,
        query: async () => [TAB],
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
        executeScript: async (details: { files?: string[]; func?: () => unknown }) => {
          if (details.files) {
            fileInjections.push(details);
            contentLoaded = true;
            return [{ result: undefined }];
          }
          // Probe: report whether the isolated world already has the content script.
          return [{ result: contentLoaded }];
        },
      },
    };

    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-bg-test=1` as string);
  });

  afterAll(() => {
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
    activatedListeners = [];
  });

  it("registers an onActivated listener", () => {
    expect(activatedListeners.length).toBe(1);
  });

  it("does not inject content.js again when it is already present", async () => {
    // The manifest content script already ran in this tab.
    contentLoaded = true;

    for (let i = 0; i < 3; i++) {
      await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
      await flush();
    }

    expect(fileInjections.length).toBe(0);
  });

  it("injects content.js once when the tab does not have it yet", async () => {
    contentLoaded = false;
    fileInjections.length = 0;

    for (let i = 0; i < 3; i++) {
      await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
      await flush();
    }

    expect(fileInjections.length).toBe(1);
  });
});
