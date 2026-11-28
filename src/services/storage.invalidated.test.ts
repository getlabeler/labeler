import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import { addConfiguration, getConfigurations, getStoredItemCount, onStorageChange } from "./storage";

/**
 * After an extension reload, a content script that is still running has `chrome.storage`
 * but an empty `chrome.runtime.id`. The storage service must not fall back to the host
 * page's own `localStorage` in that state (CLAUDE.md rule 5: fail gracefully on the host page).
 */

const g = globalThis as unknown as Record<string, unknown>;

const pageStorage: Record<string, string> = {};
const pageLocalStorage = {
  getItem: (key: string) => pageStorage[key] ?? null,
  setItem: (key: string, value: string) => {
    pageStorage[key] = value;
  },
  removeItem: (key: string) => {
    delete pageStorage[key];
  },
  clear: () => Object.keys(pageStorage).forEach((k) => delete pageStorage[k]),
  key: (i: number) => Object.keys(pageStorage)[i] ?? null,
  length: 0,
};

describe("storage after extension context invalidation", () => {
  let origChrome: unknown;
  let origLocalStorage: Storage;
  let origWindow: unknown;

  beforeEach(() => {
    origChrome = g.chrome;
    origLocalStorage = globalThis.localStorage;
    origWindow = g.window;
    globalThis.localStorage = pageLocalStorage as unknown as Storage;
    pageLocalStorage.clear();
    // The host page owns a "configurations" key of its own.
    pageStorage.configurations = JSON.stringify([{ id: "page-owned", name: "Page data" }]);
    g.chrome = {
      runtime: { id: undefined },
      storage: {
        local: {
          get: () => Promise.reject(new Error("Extension context invalidated.")),
          set: () => Promise.reject(new Error("Extension context invalidated.")),
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
    };
  });

  afterEach(() => {
    g.chrome = origChrome;
    globalThis.localStorage = origLocalStorage;
    g.window = origWindow;
  });

  it("does not read the host page's localStorage", async () => {
    expect(await getConfigurations()).toEqual([]);
    expect(await getStoredItemCount()).toBe(0);
  });

  it("does not write to the host page's localStorage", async () => {
    await addConfiguration({ id: "new", name: "New" } as never).catch(() => {});
    expect(JSON.parse(pageStorage.configurations)).toEqual([{ id: "page-owned", name: "Page data" }]);
    expect(pageStorage.labeler_rules).toBeUndefined();
  });

  it("does not subscribe to the host page's storage events", () => {
    const addEventListener = mock();
    g.window = { addEventListener, removeEventListener: mock(), localStorage: pageLocalStorage };
    const unsubscribe = onStorageChange(() => {});
    expect(addEventListener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
