import { describe, it, expect } from "bun:test";
import { watchCurrentTabUrl, currentTabWindowFromSearch, type CurrentTabApi } from "./current-tab";

type Tab = { id: number; windowId: number; active: boolean; url?: string };

/** In-memory stand-in for chrome.tabs / chrome.windows. */
function fakeBrowser(tabs: Tab[], currentWindowId = 1) {
  const activated = new Set<(info: { tabId: number; windowId: number }) => void>();
  const updated = new Set<(tabId: number, change: { url?: string; status?: string }, tab: Tab) => void>();
  const api: CurrentTabApi = {
    windows: { getCurrent: async () => ({ id: currentWindowId }) },
    tabs: {
      query: async (q: { active?: boolean; windowId?: number }) =>
        tabs.filter((t) => t.active === q.active && t.windowId === q.windowId),
      onActivated: {
        addListener: (fn) => void activated.add(fn),
        removeListener: (fn) => void activated.delete(fn),
      },
      onUpdated: {
        addListener: (fn) => void updated.add(fn as never),
        removeListener: (fn) => void updated.delete(fn as never),
      },
    },
  };
  return {
    api,
    listenerCount: () => activated.size + updated.size,
    activate(tabId: number) {
      const tab = tabs.find((t) => t.id === tabId)!;
      tabs.filter((t) => t.windowId === tab.windowId).forEach((t) => (t.active = t.id === tabId));
      activated.forEach((fn) => fn({ tabId, windowId: tab.windowId }));
    },
    navigate(tabId: number, url: string) {
      const tab = tabs.find((t) => t.id === tabId)!;
      tab.url = url;
      updated.forEach((fn) => fn(tabId, { url }, { ...tab }));
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("watchCurrentTabUrl", () => {
  it("reports the active tab URL of the side panel's window, then follows tab switches and URL changes", async () => {
    const browser = fakeBrowser([
      { id: 10, windowId: 1, active: true, url: "https://a.test/" },
      { id: 11, windowId: 1, active: false, url: "https://b.test/" },
      { id: 20, windowId: 2, active: true, url: "https://other-window.test/" },
    ]);
    const seen: (string | null)[] = [];
    watchCurrentTabUrl(browser.api, {}, (url) => seen.push(url));
    await flush();
    expect(seen).toEqual(["https://a.test/"]);

    browser.activate(11);
    await flush();
    expect(seen.at(-1)).toBe("https://b.test/");

    browser.navigate(11, "https://b.test/spa-route");
    await flush();
    expect(seen.at(-1)).toBe("https://b.test/spa-route");

    // Inactive tab and other window are ignored.
    const before = seen.length;
    browser.navigate(10, "https://a.test/background");
    browser.navigate(20, "https://other-window.test/x");
    await flush();
    expect(seen.length).toBe(before);
  });

  it("follows an explicit window instead of the current one", async () => {
    const browser = fakeBrowser([
      { id: 10, windowId: 1, active: true, url: "https://panel.test/" },
      { id: 20, windowId: 2, active: true, url: "https://target.test/" },
    ]);
    const seen: (string | null)[] = [];
    watchCurrentTabUrl(browser.api, { windowId: 2 }, (url) => seen.push(url));
    await flush();
    expect(seen).toEqual(["https://target.test/"]);
  });

  it("reports null when the active tab has no URL", async () => {
    const browser = fakeBrowser([{ id: 10, windowId: 1, active: true }]);
    const seen: (string | null)[] = [];
    watchCurrentTabUrl(browser.api, {}, (url) => seen.push(url));
    await flush();
    expect(seen).toEqual([null]);
  });

  it("stops reporting and removes its listeners after unsubscribe", async () => {
    const browser = fakeBrowser([
      { id: 10, windowId: 1, active: true, url: "https://a.test/" },
      { id: 11, windowId: 1, active: false, url: "https://b.test/" },
    ]);
    const seen: (string | null)[] = [];
    const stop = watchCurrentTabUrl(browser.api, {}, (url) => seen.push(url));
    await flush();
    stop();
    browser.activate(11);
    await flush();
    expect(seen).toEqual(["https://a.test/"]);
    expect(browser.listenerCount()).toBe(0);
  });

  it("reports null instead of throwing when the tabs API fails", async () => {
    const browser = fakeBrowser([]);
    browser.api.tabs.query = async () => {
      throw new Error("boom");
    };
    const seen: (string | null)[] = [];
    watchCurrentTabUrl(browser.api, {}, (url) => seen.push(url));
    await flush();
    expect(seen).toEqual([null]);
  });
});

describe("currentTabWindowFromSearch (test-only override)", () => {
  it("reads a numeric window id from ?currentTabWindow=", () => {
    expect(currentTabWindowFromSearch("?currentTabWindow=42")).toBe(42);
  });
  it("ignores a missing or invalid value", () => {
    expect(currentTabWindowFromSearch("")).toBeUndefined();
    expect(currentTabWindowFromSearch("?currentTabWindow=abc")).toBeUndefined();
  });
});
