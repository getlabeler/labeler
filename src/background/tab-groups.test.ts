/**
 * Unit tests for the background worker's native tab group sync.
 *
 * The background worker wires its logic to chrome.* event listeners at import
 * time, so these tests install a mocked global `chrome`, import the worker once,
 * and drive it through the captured `tabs.onUpdated` / `tabs.onActivated` listeners.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";

type Listener = (...args: unknown[]) => unknown;

interface MockTab {
  id: number;
  url: string;
  groupId: number;
}

const TAB_GROUP_ID_NONE = -1;

const listeners = {
  updated: [] as Listener[],
  activated: [] as Listener[],
  storageChanged: [] as Listener[],
  groupRemoved: [] as Listener[],
};

let localData: Record<string, unknown> = {};
let sessionData: Record<string, unknown> = {};
let tabsById: Record<number, MockTab> = {};
let nextGroupId = 900;
const calls = {
  group: [] as number[][],
  ungroup: [] as number[],
  groupUpdate: [] as Array<{ groupId: number; props: unknown }>,
};

function pick(store: Record<string, unknown>, keys?: string | string[] | null) {
  if (keys == null) return { ...store };
  const list = Array.isArray(keys) ? keys : [keys];
  const out: Record<string, unknown> = {};
  for (const k of list) if (k in store) out[k] = store[k];
  return out;
}

const chromeMock = {
  tabs: {
    onUpdated: { addListener: (fn: Listener) => listeners.updated.push(fn) },
    onActivated: { addListener: (fn: Listener) => listeners.activated.push(fn) },
    get: async (tabId: number) => ({ ...tabsById[tabId] }),
    query: async () => Object.values(tabsById).map((t) => ({ ...t })),
    group: async ({ tabIds }: { tabIds: number[] }) => {
      calls.group.push(tabIds);
      const groupId = nextGroupId++;
      for (const id of tabIds) if (tabsById[id]) tabsById[id].groupId = groupId;
      return groupId;
    },
    ungroup: async (tabIds: number | number[]) => {
      const list = Array.isArray(tabIds) ? tabIds : [tabIds];
      for (const id of list) {
        calls.ungroup.push(id);
        if (tabsById[id]) tabsById[id].groupId = TAB_GROUP_ID_NONE;
      }
    },
  },
  tabGroups: {
    TAB_GROUP_ID_NONE,
    update: async (groupId: number, props: unknown) => {
      calls.groupUpdate.push({ groupId, props });
      return { id: groupId };
    },
    onRemoved: { addListener: (fn: Listener) => listeners.groupRemoved.push(fn) },
  },
  storage: {
    local: {
      get: async (keys?: string | string[] | null) => pick(localData, keys),
      set: async (items: Record<string, unknown>) => {
        Object.assign(localData, items);
      },
    },
    session: {
      get: async (keys?: string | string[] | null) => pick(sessionData, keys),
      set: async (items: Record<string, unknown>) => {
        Object.assign(sessionData, items);
      },
    },
    onChanged: { addListener: (fn: Listener) => listeners.storageChanged.push(fn) },
  },
  scripting: {
    executeScript: async () => [],
  },
};

/** Let all pending promise chains and timers in the worker settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function addTab(tab: MockTab): MockTab {
  tabsById[tab.id] = { ...tab };
  return tabsById[tab.id];
}

/** Simulates `chrome.tabs.onUpdated` with `status: "complete"` (page load / reload). */
async function fireLoadComplete(tabId: number): Promise<void> {
  const tab = { ...tabsById[tabId] };
  for (const fn of listeners.updated) fn(tabId, { status: "complete" }, tab);
  await flush();
}

/** Simulates `chrome.tabs.onActivated` (user switches to the tab). */
async function fireActivated(tabId: number): Promise<void> {
  for (const fn of listeners.activated) fn({ tabId, windowId: 1 });
  await flush();
}

function setConfigurations(configs: unknown[]): void {
  localData = { configurations: configs };
}

function tabActionConfig(host: string, groupTab: boolean) {
  return {
    id: `cfg-${host}`,
    name: `Config for ${host}`,
    enabled: true,
    triggers: [{ type: "domain", match: host }],
    actions: [{ type: "tab", text: "[STAGING]", color: "#ef4444", groupTab }],
  };
}

beforeAll(async () => {
  (globalThis as unknown as { chrome: unknown }).chrome = chromeMock;
  await import("./index");
});

afterAll(() => {
  // Other test files (e.g. storage) switch to chrome.storage when a global chrome exists.
  delete (globalThis as unknown as { chrome?: unknown }).chrome;
});

beforeEach(() => {
  localData = {};
  sessionData = {};
  tabsById = {};
  nextGroupId = 900;
  calls.group.length = 0;
  calls.ungroup.length = 0;
  calls.groupUpdate.length = 0;
});

describe("background tab group sync: user-created groups", () => {
  it("does not ungroup a tab in a user-created group when no Labeler rule matches (page load)", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    // The user put this tab into their own group (id 42) before Labeler saw it.
    addTab({ id: 1, url: "https://news.unrelated.com/article", groupId: 42 });

    await fireLoadComplete(1);

    expect(calls.ungroup).toEqual([]);
    expect(tabsById[1].groupId).toBe(42);
  });

  it("does not ungroup a tab in a user-created group when no Labeler rule matches (tab activated)", async () => {
    setConfigurations([]);
    addTab({ id: 2, url: "https://docs.unrelated.com/", groupId: 43 });

    await fireActivated(2);

    expect(calls.ungroup).toEqual([]);
    expect(tabsById[2].groupId).toBe(43);
  });

  it("does not ungroup a tab in a user-created group when a matching tab action has groupTab: false", async () => {
    setConfigurations([tabActionConfig("staging.example.com", false)]);
    addTab({ id: 3, url: "https://staging.example.com/dashboard", groupId: 44 });

    await fireLoadComplete(3);

    expect(calls.ungroup).toEqual([]);
    expect(tabsById[3].groupId).toBe(44);
  });

  it("does not rename or recolor a user-created group when a matching tab action has groupTab: true", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 4, url: "https://staging.example.com/", groupId: 45 });

    await fireLoadComplete(4);

    expect(calls.groupUpdate.filter((c) => c.groupId === 45)).toEqual([]);
    expect(calls.ungroup).toEqual([]);
    expect(tabsById[4].groupId).toBe(45);
  });
});

describe("background tab group sync: Labeler-created groups", () => {
  it("groups an ungrouped tab and styles the new group when groupTab: true matches", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 10, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });

    await fireLoadComplete(10);

    expect(calls.group).toEqual([[10]]);
    const groupId = tabsById[10].groupId;
    expect(groupId).not.toBe(TAB_GROUP_ID_NONE);
    expect(calls.groupUpdate).toContainEqual({
      groupId,
      props: { title: "[STAGING]", color: "red" },
    });
  });

  it("ungroups the tab from the Labeler-created group when the rule stops matching", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 11, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(11);
    const labelerGroupId = tabsById[11].groupId;
    expect(labelerGroupId).not.toBe(TAB_GROUP_ID_NONE);

    // The user navigates the same tab to a site that no rule matches.
    tabsById[11].url = "https://news.unrelated.com/";
    await fireLoadComplete(11);

    expect(calls.ungroup).toEqual([11]);
    expect(tabsById[11].groupId).toBe(TAB_GROUP_ID_NONE);
  });

  it("ungroups the tab from the Labeler-created group when groupTab is turned off", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 12, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(12);
    expect(tabsById[12].groupId).not.toBe(TAB_GROUP_ID_NONE);

    setConfigurations([tabActionConfig("staging.example.com", false)]);
    await fireActivated(12);

    expect(calls.ungroup).toEqual([12]);
  });

  it("reuses and restyles its own group on later syncs instead of creating a new one", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 13, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(13);
    const labelerGroupId = tabsById[13].groupId;

    await fireActivated(13);

    expect(calls.group).toEqual([[13]]);
    expect(calls.groupUpdate.filter((c) => c.groupId === labelerGroupId).length).toBe(2);
  });

  it("still recognizes its own group after the service worker loses in-memory state", async () => {
    // Simulates a group created before the MV3 worker was suspended: only the
    // persisted session record knows that Labeler owns group 777.
    setConfigurations([]);
    sessionData = { labeler_owned_tab_groups: [777] };
    addTab({ id: 14, url: "https://news.unrelated.com/", groupId: 777 });

    await fireLoadComplete(14);

    expect(calls.ungroup).toEqual([14]);
  });
});
