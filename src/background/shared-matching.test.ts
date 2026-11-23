/**
 * The background worker and the content script must pick the same winning
 * configuration (First-Match-Wins, specs/spec.md "Evaluation Precedence").
 * The tab action that the background applies (native tab group title/color)
 * must come only from that winning configuration.
 *
 * The worker wires its logic to chrome.* listeners at import time, so these tests
 * install a mocked `chrome`, import a fresh copy of the worker, and drive it
 * through the captured `tabs.onUpdated` listener.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { getActiveTabActions, getConfigurationStatuses } from "../engine/evaluator";
import type { PageEvaluationContext } from "../engine/context/page-context";
import type { Configuration } from "../schema/configuration";

type Listener = (...args: unknown[]) => unknown;

interface MockTab {
  id: number;
  url: string;
  groupId: number;
}

const TAB_GROUP_ID_NONE = -1;
const g = globalThis as unknown as Record<string, unknown>;
const savedChrome = g.chrome;

const updatedListeners: Listener[] = [];
let localData: Record<string, unknown> = {};
let sessionData: Record<string, unknown> = {};
let tabsById: Record<number, MockTab> = {};
let nextGroupId = 500;
const calls = {
  group: [] as number[][],
  groupUpdate: [] as Array<{ groupId: number; props: { title?: string; color?: string } }>,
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
    onUpdated: { addListener: (fn: Listener) => updatedListeners.push(fn) },
    onActivated: { addListener: () => {} },
    get: async (tabId: number) => ({ ...tabsById[tabId] }),
    query: async () => Object.values(tabsById).map((t) => ({ ...t })),
    group: async ({ tabIds }: { tabIds: number[] }) => {
      calls.group.push(tabIds);
      const groupId = nextGroupId++;
      for (const id of tabIds) if (tabsById[id]) tabsById[id].groupId = groupId;
      return groupId;
    },
    ungroup: async (tabIds: number | number[]) => {
      for (const id of Array.isArray(tabIds) ? tabIds : [tabIds]) {
        if (tabsById[id]) tabsById[id].groupId = TAB_GROUP_ID_NONE;
      }
    },
  },
  tabGroups: {
    TAB_GROUP_ID_NONE,
    update: async (groupId: number, props: { title?: string; color?: string }) => {
      calls.groupUpdate.push({ groupId, props });
      return { id: groupId };
    },
    onRemoved: { addListener: () => {} },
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
    onChanged: { addListener: () => {} },
  },
  scripting: {
    executeScript: async () => [{ result: true }],
  },
};

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
}

let nextTabId = 1;

/** Loads `url` in a new ungrouped tab and returns the group title the worker applied, if any. */
async function syncUrl(configs: unknown[], url: string): Promise<{ grouped: boolean; title?: string }> {
  localData = { configurations: configs };
  const id = nextTabId++;
  tabsById[id] = { id, url, groupId: TAB_GROUP_ID_NONE };
  const groupsBefore = calls.group.length;
  const updatesBefore = calls.groupUpdate.length;
  for (const fn of updatedListeners) fn(id, { status: "complete" }, { ...tabsById[id] });
  await flush();
  const grouped = calls.group.length > groupsBefore;
  const update = calls.groupUpdate.slice(updatesBefore).at(-1);
  return { grouped, title: update?.props.title };
}

/** URL-only page context, as the background worker can build it from a tab URL. */
function urlContext(url: string): PageEvaluationContext {
  const u = new URL(url);
  return {
    href: u.href,
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
    cookies: {},
    localStorage: {},
    sessionStorage: {},
  };
}

beforeAll(async () => {
  g.chrome = chromeMock;
  await import(/* fresh module instance */ `./index.ts?labeler-shared-matching=1` as string);
});

afterAll(() => {
  if (savedChrome === undefined) delete g.chrome;
  else g.chrome = savedChrome;
});

beforeEach(() => {
  localData = {};
  sessionData = {};
  tabsById = {};
  calls.group.length = 0;
  calls.groupUpdate.length = 0;
});

const bannerOnly = (id: string, host: string) => ({
  id,
  name: `Banner ${id}`,
  enabled: true,
  triggers: [{ type: "domain", match: host }],
  actions: [{ type: "banner", position: "top", text: "BANNER", color: "#10b981" }],
});

const groupingTab = (id: string, trigger: Record<string, unknown>, text = "WRONG") => ({
  id,
  name: `Tab ${id}`,
  enabled: true,
  triggers: [trigger],
  actions: [{ type: "tab", text, mode: "prefix", color: "#ef4444", groupTab: true }],
});

describe("background tab actions follow First-Match-Wins", () => {
  it("does not group the tab with a lower configuration when the first match has no tab action", async () => {
    const configs = [
      bannerOnly("c1", "app.labeler.test"),
      groupingTab("c2", { type: "domain", match: "app.labeler.test" }),
    ];

    const result = await syncUrl(configs, "http://app.labeler.test:4100/");

    expect(calls.group).toEqual([]);
    expect(calls.groupUpdate).toEqual([]);
    expect(result).toEqual({ grouped: false, title: undefined });
  });

  it("evaluates regex triggers as regular expressions, not as host names", async () => {
    // A path regex: the page host is not "^/admin", so the old host matcher never matched it.
    const configs = [groupingTab("re", { type: "regex", pattern: "^/admin" }, "ADMIN")];

    const result = await syncUrl(configs, "https://console.example.com/admin/users");

    expect(result).toEqual({ grouped: true, title: "ADMIN" });
  });

  it("evaluates domain triggers with matchType regex as regular expressions", async () => {
    const configs = [
      groupingTab("re2", { type: "domain", matchType: "regex", pattern: "^staging\\." }, "STG"),
    ];

    const result = await syncUrl(configs, "https://staging.example.com/");

    expect(result).toEqual({ grouped: true, title: "STG" });
  });

  it("respects matchType exact: a subdomain of the pattern host does not match", async () => {
    const configs = [
      groupingTab("exact", { type: "domain", match: "example.com", matchType: "exact" }, "EXACT"),
    ];

    const result = await syncUrl(configs, "https://staging.example.com/");

    expect(result.grouped).toBe(false);
  });

  it("matches wildcard triggers", async () => {
    const configs = [groupingTab("wc", { type: "wildcard", pattern: "*.example.com" }, "WILD")];

    const result = await syncUrl(configs, "https://staging.example.com/");

    expect(result).toEqual({ grouped: true, title: "WILD" });
  });

  it("skips inactive configurations and uses the next match", async () => {
    const configs = [
      { ...groupingTab("off", { type: "domain", match: "app.labeler.test" }, "OFF"), isActive: false },
      groupingTab("on", { type: "domain", match: "app.labeler.test" }, "ON"),
    ];

    const result = await syncUrl(configs, "http://app.labeler.test/");

    expect(result).toEqual({ grouped: true, title: "ON" });
  });
});

describe("background tab actions: configurations without triggers", () => {
  it("never matches a configuration with zero triggers", async () => {
    const configs = [
      {
        id: "no-triggers",
        name: "No triggers",
        enabled: true,
        triggers: [],
        actions: [{ type: "tab", text: "EVERYWHERE", color: "#ef4444", groupTab: true }],
      },
    ];

    const result = await syncUrl(configs, "https://anything.example.org/");

    expect(result.grouped).toBe(false);
    expect(calls.groupUpdate).toEqual([]);
  });

  it("does not let a zero-trigger configuration shadow a lower matching configuration", async () => {
    const configs = [
      {
        id: "no-triggers",
        name: "No triggers",
        enabled: true,
        actions: [{ type: "tab", text: "EVERYWHERE", color: "#ef4444", groupTab: true }],
      },
      groupingTab("real", { type: "domain", match: "app.labeler.test" }, "REAL"),
    ];

    const result = await syncUrl(configs, "http://app.labeler.test/");

    expect(result).toEqual({ grouped: true, title: "REAL" });
  });
});

describe("parity: background tab action equals the content script's first tab action", () => {
  const table: Array<{ name: string; url: string; configs: unknown[] }> = [
    {
      name: "first match has no tab action",
      url: "http://app.labeler.test:4100/",
      configs: [
        bannerOnly("p1", "app.labeler.test"),
        groupingTab("p2", { type: "domain", match: "app.labeler.test" }),
      ],
    },
    {
      name: "first match has a tab action",
      url: "http://app.labeler.test/",
      configs: [
        groupingTab("p3", { type: "domain", match: "app.labeler.test" }, "FIRST"),
        groupingTab("p4", { type: "domain", match: "app.labeler.test" }, "SECOND"),
      ],
    },
    {
      name: "regex path trigger",
      url: "https://console.example.com/admin/users",
      configs: [groupingTab("p5", { type: "regex", pattern: "/admin" }, "ADMIN")],
    },
    {
      name: "exact domain does not match a subdomain",
      url: "https://staging.example.com/",
      configs: [
        groupingTab("p6", { type: "domain", match: "example.com", matchType: "exact" }, "EXACT"),
        groupingTab("p7", { type: "domain", match: "example.com", matchType: "subdomain" }, "SUB"),
      ],
    },
    {
      name: "wildcard",
      url: "https://a.b.example.com/",
      configs: [groupingTab("p8", { type: "wildcard", pattern: "*.example.com" }, "WILD")],
    },
    {
      name: "zero triggers then a match",
      url: "http://app.labeler.test/",
      configs: [
        { id: "p9", name: "none", enabled: true, triggers: [], actions: [{ type: "tab", text: "NONE", groupTab: true }] },
        groupingTab("p10", { type: "domain", match: "app.labeler.test" }, "AFTER"),
      ],
    },
    {
      name: "no configuration matches",
      url: "https://nothing.example.net/",
      configs: [groupingTab("p11", { type: "domain", match: "app.labeler.test" })],
    },
  ];

  for (const row of table) {
    it(row.name, async () => {
      const expected = getActiveTabActions(row.configs as Configuration[], urlContext(row.url))[0];

      const result = await syncUrl(row.configs, row.url);

      if (expected?.groupTab) {
        expect(result).toEqual({ grouped: true, title: expected.text });
      } else {
        expect(result.grouped).toBe(false);
      }
    });
  }
});

describe("background tab actions agree with the side panel status (IP-only hosts and ports)", () => {
  const configs = [
    groupingTab("ip-port", { type: "domain", pattern: "127.0.0.1:4100" }, "IP-PORT"),
    groupingTab("ip", { type: "domain", pattern: "127.0.0.1" }, "IP"),
    groupingTab("lh", { type: "domain", pattern: "localhost:3000" }, "LH"),
    groupingTab("re", { type: "regex", pattern: "^/admin" }, "ADMIN"),
  ];
  const titles: Record<string, string> = { "ip-port": "IP-PORT", ip: "IP", lh: "LH", re: "ADMIN" };
  for (const [url, expected] of [
    ["http://127.0.0.1:4100/", "ip-port"],
    ["http://127.0.0.1:4101/", "ip"],
    ["http://localhost:3000/x", "lh"],
    ["http://localhost:3001/admin", "re"],
    ["http://localhost:3001/", null],
  ] as const) {
    it(`${url} groups with ${expected ?? "nothing"}, the side panel's Applied configuration`, async () => {
      const applied =
        getConfigurationStatuses(configs as unknown as Configuration[], url).find((s) => s.status === "applied")
          ?.id ?? null;
      expect(applied).toBe(expected);

      const result = await syncUrl(configs, url);

      expect(result).toEqual(
        expected ? { grouped: true, title: titles[expected] } : { grouped: false, title: undefined }
      );
    });
  }
});
