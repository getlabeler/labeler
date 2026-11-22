import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";

/**
 * SPA routing: the page calls `history.pushState` in the main world, which the content script
 * (isolated world) cannot hook. Chrome reports the new URL through `chrome.tabs.onUpdated`
 * (`changeInfo.url`), so the background worker forwards it to the tab's content script.
 */

type Listener = (...args: unknown[]) => unknown;

const g = globalThis as unknown as Record<string, unknown>;
const savedChrome = g.chrome;

const TAB = { id: 11, url: "http://spa.labeler.test/org/alpha/env/prod", groupId: -1, active: true };

let updatedListeners: Listener[] = [];
let sent: Array<{ tabId: number; message: unknown }> = [];
let rejectSend = false;

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

describe("background: forwards tab URL changes to the content script", () => {
  beforeAll(async () => {
    g.chrome = {
      storage: {
        local: { get: async () => ({ configurations: [] }) },
        onChanged: { addListener: () => {} },
      },
      tabs: {
        get: async () => TAB,
        query: async () => [TAB],
        onUpdated: {
          addListener: (fn: Listener) => {
            updatedListeners.push(fn);
          },
        },
        onActivated: { addListener: () => {} },
        sendMessage: (tabId: number, message: unknown) => {
          sent.push({ tabId, message });
          return rejectSend
            ? Promise.reject(new Error("Could not establish connection. Receiving end does not exist."))
            : Promise.resolve(undefined);
        },
        group: async () => 1,
        ungroup: async () => {},
      },
      tabGroups: { TAB_GROUP_ID_NONE: -1, update: async () => {} },
      scripting: { executeScript: async () => [{ result: true }] },
    };

    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-bg-url-changed=1` as string);
  });

  beforeEach(() => {
    sent = [];
    rejectSend = false;
  });

  afterAll(() => {
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
    updatedListeners = [];
  });

  it("sends labeler:url-changed once when changeInfo.url is set", async () => {
    expect(updatedListeners.length).toBe(1);
    updatedListeners[0](TAB.id, { url: TAB.url }, TAB);
    await flush();
    expect(sent).toEqual([{ tabId: TAB.id, message: { type: "labeler:url-changed" } }]);
  });

  it("does not send a message for status-only updates", async () => {
    updatedListeners[0](TAB.id, { status: "complete" }, TAB);
    updatedListeners[0](TAB.id, { status: "loading" }, TAB);
    await flush();
    expect(sent).toEqual([]);
  });

  it("swallows the error when the tab has no content script", async () => {
    rejectSend = true;
    expect(() => updatedListeners[0](TAB.id, { url: TAB.url }, TAB)).not.toThrow();
    await flush();
    expect(sent.length).toBe(1);
  });
});
