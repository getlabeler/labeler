import { describe, it, expect, beforeAll, afterAll, spyOn } from "bun:test";

/**
 * Firefox has no chrome.sidePanel and (in Labeler's Firefox manifest) no chrome.tabGroups.
 * The toolbar click must toggle the sidebar, and a tab action that asks for grouping must
 * skip grouping quietly.
 */

type Listener = (...args: unknown[]) => unknown;

const g = globalThis as unknown as Record<string, unknown>;
const savedChrome = g.chrome;

const TAB = { id: 9, url: "http://app.labeler.test/?env=production", groupId: -1, active: true };

const CONFIGS = [
  {
    id: "c1",
    name: "Prod",
    enabled: true,
    triggers: [{ type: "domain", match: "app.labeler.test" }],
    actions: [{ type: "tab", text: "PROD", mode: "prefix", color: "red", groupTab: true }],
  },
];

const clickListeners: Listener[] = [];
const activatedListeners: Listener[] = [];
let toggles = 0;
const groupCalls: unknown[] = [];

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

describe("background on Firefox", () => {
  let warn: ReturnType<typeof spyOn>;
  let error: ReturnType<typeof spyOn>;

  beforeAll(async () => {
    warn = spyOn(console, "warn");
    error = spyOn(console, "error");
    g.chrome = {
      action: { onClicked: { addListener: (fn: Listener) => clickListeners.push(fn) } },
      sidebarAction: {
        toggle: async () => {
          toggles++;
        },
      },
      storage: {
        local: { get: async () => ({ configurations: CONFIGS }), set: async () => {} },
        onChanged: { addListener: () => {} },
      },
      tabs: {
        get: async () => TAB,
        query: async () => [TAB],
        onUpdated: { addListener: () => {} },
        onActivated: { addListener: (fn: Listener) => activatedListeners.push(fn) },
        group: async (arg: unknown) => {
          groupCalls.push(arg);
          return 1;
        },
        ungroup: async () => {},
      },
      scripting: { executeScript: async () => [{ result: true }] },
    };
    await import(`./index.ts?labeler-bg-firefox=1` as string);
  });

  afterAll(() => {
    warn.mockRestore();
    error.mockRestore();
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
  });

  it("toggles the sidebar when the toolbar button is clicked", async () => {
    expect(clickListeners.length).toBe(1);
    clickListeners[0]({ id: 1 });
    await flush();
    expect(toggles).toBe(1);
  });

  it("skips tab grouping without errors when tabGroups is not available", async () => {
    await activatedListeners[0]({ tabId: TAB.id, windowId: 1 });
    await flush();
    expect(groupCalls.length).toBe(0);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
