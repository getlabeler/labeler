/**
 * Unit tests for the background worker's native tab group sync.
 *
 * The background worker wires its logic to chrome.* event listeners at import
 * time, so these tests install a mocked global `chrome`, import the worker once,
 * and drive it through the captured `tabs.onUpdated` / `tabs.onActivated` listeners.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { LIBRARY_KEY, SCHEMA_VERSION } from "../schema/values";

type Listener = (...args: unknown[]) => unknown;

interface MockTab {
  id: number;
  url: string;
  groupId: number;
  windowId?: number;
}

interface MockGroup {
  id: number;
  windowId: number;
  title?: string;
  color?: string;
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
let groupsById: Record<number, MockGroup> = {};
let nextGroupId = 900;
const calls = {
  group: [] as number[][],
  groupInto: [] as Array<number | null>,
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
    query: async (filter: { groupId?: number } = {}) =>
      Object.values(tabsById)
        .filter((t) => filter.groupId === undefined || t.groupId === filter.groupId)
        .map((t) => ({ ...t })),
    group: async ({
      tabIds,
      groupId: joinId,
      createProperties,
    }: {
      tabIds: number[];
      groupId?: number;
      createProperties?: { windowId?: number };
    }) => {
      calls.group.push(tabIds);
      calls.groupInto.push(joinId ?? null);
      let groupId = joinId;
      if (groupId === undefined) {
        groupId = nextGroupId++;
        const windowId = createProperties?.windowId ?? tabsById[tabIds[0]]?.windowId ?? 1;
        groupsById[groupId] = { id: groupId, windowId };
      }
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
    update: async (groupId: number, props: { title?: string; color?: string }) => {
      calls.groupUpdate.push({ groupId, props });
      groupsById[groupId] = { ...(groupsById[groupId] ?? { id: groupId, windowId: 1 }), ...props };
      return { ...groupsById[groupId] };
    },
    get: async (groupId: number) => {
      const group = groupsById[groupId];
      if (!group) throw new Error(`No group ${groupId}`);
      return { ...group };
    },
    query: async ({ windowId }: { windowId?: number } = {}) =>
      Object.values(groupsById)
        // Chrome drops a group when its last tab leaves it.
        .filter((g) => Object.values(tabsById).some((t) => t.groupId === g.id))
        .filter((g) => windowId === undefined || g.windowId === windowId)
        .map((g) => ({ ...g })),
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
  tabsById[tab.id] = { windowId: 1, ...tab };
  // A tab created inside a group the user made: record that group in its window.
  if (tab.groupId !== TAB_GROUP_ID_NONE && !groupsById[tab.groupId]) {
    groupsById[tab.groupId] = { id: tab.groupId, windowId: tab.windowId ?? 1, title: "User group", color: "purple" };
  }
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
  localData = { [LIBRARY_KEY]: { schemaVersion: SCHEMA_VERSION, configurations: configs } };
}

function tabActionConfig(host: string, groupTab: boolean) {
  return {
    id: `cfg-${host}`,
    name: `Config for ${host}`,
    enabled: true,
    triggers: [{ type: "host", pattern: host }],
    actions: [{ type: "browser-tab", text: "[STAGING]", color: "#ef4444", groupTab }],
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
  groupsById = {};
  nextGroupId = 900;
  calls.group.length = 0;
  calls.groupInto.length = 0;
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

  it("keeps the tab in its own group on later syncs instead of creating a new one", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 13, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(13);
    const labelerGroupId = tabsById[13].groupId;

    await fireActivated(13);

    expect(calls.group).toEqual([[13]]);
    expect(tabsById[13].groupId).toBe(labelerGroupId);
    // The group already has the right title and color, so it is not restyled again.
    expect(calls.groupUpdate.filter((c) => c.groupId === labelerGroupId).length).toBe(1);
  });

  it("restyles a group with one tab when the label changes", async () => {
    setConfigurations([tabActionConfig("staging.example.com", true)]);
    addTab({ id: 15, url: "https://staging.example.com/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(15);
    const labelerGroupId = tabsById[15].groupId;

    setConfigurations([
      { ...tabActionConfig("staging.example.com", true), actions: [{ type: "browser-tab", text: "[STG]", color: "blue", groupTab: true }] },
    ]);
    await fireActivated(15);

    expect(tabsById[15].groupId).toBe(labelerGroupId);
    expect(groupsById[labelerGroupId]).toMatchObject({ title: "[STG]", color: "blue" });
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

describe("background tab group sync: one group per label (tab-title spec §1.6)", () => {
  function labelConfig(host: string, text: string, color: string) {
    return {
      id: `cfg-${host}`,
      name: `Config for ${host}`,
      enabled: true,
      triggers: [{ type: "host", pattern: host }],
      actions: [{ type: "browser-tab", text, color, groupTab: true }],
    };
  }

  it("puts a second matching tab in the same window into the existing group", async () => {
    setConfigurations([labelConfig("app.acme.corp", "PROD", "#ef4444")]);
    addTab({ id: 20, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    addTab({ id: 21, url: "https://app.acme.corp/orders", groupId: TAB_GROUP_ID_NONE });

    await fireLoadComplete(20);
    await fireLoadComplete(21);

    expect(tabsById[20].groupId).not.toBe(TAB_GROUP_ID_NONE);
    expect(tabsById[21].groupId).toBe(tabsById[20].groupId);
    expect(Object.keys(groupsById)).toHaveLength(1);
    expect(groupsById[tabsById[20].groupId]).toMatchObject({ title: "PROD", color: "red" });
  });

  it("makes one group when two matching tabs load at the same time", async () => {
    setConfigurations([labelConfig("app.acme.corp", "PROD", "#ef4444")]);
    addTab({ id: 22, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    addTab({ id: 23, url: "https://app.acme.corp/orders", groupId: TAB_GROUP_ID_NONE });

    for (const id of [22, 23]) {
      const tab = { ...tabsById[id] };
      for (const fn of listeners.updated) fn(id, { status: "complete" }, tab);
    }
    await flush();

    expect(tabsById[23].groupId).toBe(tabsById[22].groupId);
    expect(Object.keys(groupsById)).toHaveLength(1);
  });

  it("does not share a group across windows", async () => {
    setConfigurations([labelConfig("app.acme.corp", "PROD", "#ef4444")]);
    addTab({ id: 24, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE, windowId: 1 });
    addTab({ id: 25, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE, windowId: 2 });

    await fireLoadComplete(24);
    await fireLoadComplete(25);

    expect(tabsById[25].groupId).not.toBe(tabsById[24].groupId);
    expect(groupsById[tabsById[25].groupId].windowId).toBe(2);
  });

  it("keeps different labels in different groups", async () => {
    setConfigurations([
      labelConfig("app.acme.corp", "PROD", "#ef4444"),
      labelConfig("staging.acme.corp", "STAGING", "#f97316"),
    ]);
    addTab({ id: 26, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    addTab({ id: 27, url: "https://staging.acme.corp/", groupId: TAB_GROUP_ID_NONE });

    await fireLoadComplete(26);
    await fireLoadComplete(27);

    expect(tabsById[27].groupId).not.toBe(tabsById[26].groupId);
    expect(groupsById[tabsById[27].groupId]).toMatchObject({ title: "STAGING", color: "orange" });
  });

  it("moves a relabelled tab out of a shared group and leaves the other tabs' group as it was", async () => {
    setConfigurations([
      labelConfig("app.acme.corp", "PROD", "#ef4444"),
      labelConfig("staging.acme.corp", "STAGING", "#f97316"),
    ]);
    addTab({ id: 28, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    addTab({ id: 29, url: "https://app.acme.corp/orders", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(28);
    await fireLoadComplete(29);
    const prodGroup = tabsById[28].groupId;

    tabsById[29].url = "https://staging.acme.corp/";
    await fireLoadComplete(29);

    expect(tabsById[28].groupId).toBe(prodGroup);
    expect(groupsById[prodGroup]).toMatchObject({ title: "PROD", color: "red" });
    expect(tabsById[29].groupId).not.toBe(prodGroup);
    expect(groupsById[tabsById[29].groupId]).toMatchObject({ title: "STAGING", color: "orange" });
  });

  it("moves a relabelled tab into an existing group for its new label", async () => {
    setConfigurations([
      labelConfig("app.acme.corp", "PROD", "#ef4444"),
      labelConfig("staging.acme.corp", "STAGING", "#f97316"),
    ]);
    addTab({ id: 30, url: "https://staging.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    addTab({ id: 31, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(30);
    await fireLoadComplete(31);
    const stagingGroup = tabsById[30].groupId;

    tabsById[31].url = "https://staging.acme.corp/other";
    await fireLoadComplete(31);

    expect(tabsById[31].groupId).toBe(stagingGroup);
  });

  it("never joins a user-made group that has the same title and color", async () => {
    setConfigurations([labelConfig("app.acme.corp", "PROD", "#ef4444")]);
    // The user made a group "PROD" (red) by hand around an unrelated tab.
    addTab({ id: 32, url: "https://news.unrelated.com/", groupId: 50 });
    groupsById[50] = { id: 50, windowId: 1, title: "PROD", color: "red" };
    addTab({ id: 33, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });

    await fireLoadComplete(33);

    expect(tabsById[33].groupId).not.toBe(50);
    expect(calls.groupInto).not.toContain(50);
  });
});

describe("background tab group sync: stale syncs and browser pages", () => {
  function prodConfig() {
    return {
      id: "cfg-prod",
      name: "Prod",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.acme.corp" }],
      actions: [{ type: "browser-tab", text: "PROD", color: "#ef4444", groupTab: true }],
    };
  }

  it("does not group a tab when it navigated away after the sync read its URL", async () => {
    setConfigurations([prodConfig()]);
    addTab({ id: 40, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    const staleSnapshot = { ...tabsById[40] };
    // The tab moves on before the queued group change runs.
    tabsById[40].url = "https://news.unrelated.com/";

    for (const fn of listeners.updated) fn(40, { status: "complete" }, staleSnapshot);
    await flush();

    expect(calls.group).toEqual([]);
    expect(tabsById[40].groupId).toBe(TAB_GROUP_ID_NONE);
  });

  it("takes a tab out of its Labeler group when it opens a browser page", async () => {
    setConfigurations([prodConfig()]);
    addTab({ id: 41, url: "https://app.acme.corp/", groupId: TAB_GROUP_ID_NONE });
    await fireLoadComplete(41);
    expect(tabsById[41].groupId).not.toBe(TAB_GROUP_ID_NONE);

    tabsById[41].url = "chrome://extensions/";
    await fireLoadComplete(41);

    expect(calls.ungroup).toEqual([41]);
  });
});
