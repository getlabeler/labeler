import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { VALIDATED_COPY_VERSION } from "../schema/values";

/**
 * The background worker can run `content.js` again in a tab where the manifest already injected it.
 * Each run of the bundle executes `src/content/index.ts` again in the same isolated world. These
 * tests load the entry module twice (cache-busted) in one fake page environment and check that the
 * second run does not install a second set of hooks, listeners or managers.
 */

type AnyRecord = Record<string, unknown>;

const GLOBAL_KEYS = [
  "document",
  "window",
  "history",
  "chrome",
  "MutationObserver",
  "__labelerContentLoaded",
] as const;

const saved: AnyRecord = {};
const g = globalThis as unknown as AnyRecord;

let storageListeners: unknown[] = [];
let windowListeners: Array<{ type: string; fn: () => void }> = [];
let navigationListeners: Array<{ type: string; fn: () => void }> = [];
let runtimeMessageListeners: Array<(message: unknown) => void> = [];
let storageGetCalls = 0;
/** What chrome.storage.local.get returns (the validated copy is under configurations_validated). */
let storedData: Record<string, unknown> = {};
let sentMessages: unknown[] = [];
let observerCount = 0;
let originalPushState: (...args: unknown[]) => void;
let originalReplaceState: (...args: unknown[]) => void;

function makeElement(tag: string): AnyRecord {
  const el: AnyRecord = {
    tagName: tag.toUpperCase(),
    style: {},
    textContent: "",
    attributes: {} as Record<string, string>,
    setAttribute(name: string, value: string) {
      (el.attributes as Record<string, string>)[name] = value;
    },
    getAttribute(name: string) {
      return (el.attributes as Record<string, string>)[name] ?? null;
    },
    appendChild(child: unknown) {
      return child;
    },
    attachShadow() {
      return {
        appendChild: (c: unknown) => c,
        querySelector: () => null,
      };
    },
    remove() {},
  };
  return el;
}

function installFakePage(): void {
  for (const key of GLOBAL_KEYS) saved[key] = g[key];

  const titleEl = makeElement("title");
  const head = makeElement("head");
  const documentElement = makeElement("html");

  g.document = {
    readyState: "complete",
    title: "Dashboard",
    cookie: "",
    head,
    documentElement,
    addEventListener() {},
    querySelector: (sel: string) => (sel === "title" ? titleEl : null),
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: (tag: string) => makeElement(tag),
    contains: () => true,
  };

  originalPushState = function pushState() {};
  originalReplaceState = function replaceState() {};
  g.history = { pushState: originalPushState, replaceState: originalReplaceState };

  g.window = {
    location: { hostname: "app.labeler.test", pathname: "/", search: "", href: "http://app.labeler.test/" },
    addEventListener: (type: string, fn: () => void) => {
      windowListeners.push({ type, fn });
    },
    removeEventListener: () => {},
    // Navigation API (Chromium 102+): fires for main-world pushState / replaceState too.
    navigation: {
      addEventListener: (type: string, fn: () => void) => {
        navigationListeners.push({ type, fn });
      },
      removeEventListener: () => {},
    },
  };

  g.MutationObserver = class {
    constructor() {
      observerCount++;
    }
    observe() {}
    disconnect() {}
  };

  g.chrome = {
    storage: {
      local: {
        get: async () => {
          storageGetCalls++;
          return storedData;
        },
      },
      onChanged: {
        addListener: (fn: unknown) => {
          storageListeners.push(fn);
        },
        removeListener: () => {},
      },
    },
    runtime: {
      onMessage: {
        addListener: (fn: (message: unknown) => void) => {
          runtimeMessageListeners.push(fn);
        },
        removeListener: () => {},
      },
      sendMessage: async (message: unknown) => {
        sentMessages.push(message);
        return { ok: true };
      },
    },
  };

  delete g.__labelerContentLoaded;
}

function restoreGlobals(): void {
  for (const key of GLOBAL_KEYS) {
    if (saved[key] === undefined) delete g[key];
    else g[key] = saved[key];
  }
}

describe("content script entry: repeated injection", () => {
  let pushStateAfterFirst: unknown;
  let replaceStateAfterFirst: unknown;
  let storageAfterFirst = 0;
  let popstateAfterFirst = 0;
  let observersAfterFirst = 0;
  let navigationAfterFirst = 0;
  let runtimeAfterFirst = 0;

  beforeAll(async () => {
    installFakePage();

    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=1` as string);
    // Let the async initial evaluation finish.
    await new Promise((r) => setTimeout(r, 10));

    pushStateAfterFirst = (g.history as AnyRecord).pushState;
    replaceStateAfterFirst = (g.history as AnyRecord).replaceState;
    storageAfterFirst = storageListeners.length;
    popstateAfterFirst = windowListeners.filter((l) => l.type === "popstate").length;
    observersAfterFirst = observerCount;
    navigationAfterFirst = navigationListeners.length;
    runtimeAfterFirst = runtimeMessageListeners.length;

    // Simulate the background running `content.js` again in the same isolated world.
    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=2` as string);
    await new Promise((r) => setTimeout(r, 10));
  });

  afterAll(() => {
    restoreGlobals();
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
  });

  it("first run installs the listeners once", () => {
    expect(storageAfterFirst).toBe(1);
    expect(popstateAfterFirst).toBe(1);
    expect(navigationAfterFirst).toBeGreaterThan(0);
    expect(runtimeAfterFirst).toBe(1);
  });

  it("does not monkey-patch history.pushState / replaceState in the isolated world", () => {
    // A wrapper in the isolated world never sees the page's own (main-world) calls.
    expect(pushStateAfterFirst).toBe(originalPushState);
    expect(replaceStateAfterFirst).toBe(originalReplaceState);
    expect((g.history as AnyRecord).pushState).toBe(originalPushState);
    expect((g.history as AnyRecord).replaceState).toBe(originalReplaceState);
  });

  it("second run does not register another Navigation API or runtime message listener", () => {
    expect(navigationListeners.length).toBe(navigationAfterFirst);
    expect(runtimeMessageListeners.length).toBe(1);
  });

  it("second run does not register another storage change listener", () => {
    expect(storageListeners.length).toBe(1);
  });

  it("registers one web storage event listener for live values, and no second one", () => {
    expect(windowListeners.filter((l) => l.type === "storage").length).toBe(1);
  });

  it("second run does not register another popstate listener", () => {
    expect(windowListeners.filter((l) => l.type === "popstate").length).toBe(1);
  });

  it("second run does not create another TabIndicatorManager title observer", () => {
    expect(observerCount).toBe(observersAfterFirst);
  });

  it("marks the isolated world as loaded", () => {
    expect(g.__labelerContentLoaded).toBe(true);
  });
});

describe("content script entry: SPA URL changes (page calls history.pushState in the main world)", () => {
  const settle = () => new Promise((r) => setTimeout(r, 10));
  const location = () => (g.window as { location: AnyRecord }).location;

  function setUrl(pathname: string): void {
    const loc = location();
    loc.pathname = pathname;
    loc.href = `http://app.labeler.test${pathname}`;
  }

  function fireNavigation(): void {
    for (const l of navigationListeners) l.fn();
  }

  function fireRuntimeMessage(message: unknown): void {
    for (const fn of runtimeMessageListeners) fn(message);
  }

  beforeAll(async () => {
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
    installFakePage();
    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=spa` as string);
    await settle();
  });

  afterAll(() => {
    restoreGlobals();
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
  });

  it("re-evaluates exactly once when the Navigation API reports a new URL", async () => {
    const before = storageGetCalls;
    setUrl("/org/alpha/env/prod");
    fireNavigation();
    await settle();
    expect(storageGetCalls - before).toBe(1);
  });

  it("does not re-evaluate for navigation events without a URL change", async () => {
    const before = storageGetCalls;
    fireNavigation();
    await settle();
    expect(storageGetCalls - before).toBe(0);
  });

  it("re-evaluates once on the background url-changed message", async () => {
    const before = storageGetCalls;
    setUrl("/dashboard");
    fireRuntimeMessage({ type: "labeler:url-changed" });
    // The same change reported again by the Navigation API is deduplicated.
    fireNavigation();
    await settle();
    expect(storageGetCalls - before).toBe(1);
  });
});

describe("content script entry: the validated copy", () => {
  const PUBLISH = { type: "labeler:publish-configurations" };
  const config = {
    id: "c1",
    name: "C1",
    enabled: true,
    triggers: [{ type: "host", pattern: "example.test" }],
    extractions: [],
    transformations: [],
    actions: [],
  };

  afterAll(() => {
    restoreGlobals();
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
    storedData = {};
    sentMessages = [];
  });

  it("asks the background for the copy when there is none", async () => {
    storedData = {};
    sentMessages = [];
    installFakePage();
    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=copy-missing` as string);
    await new Promise((r) => setTimeout(r, 10));
    expect(sentMessages).toEqual([PUBLISH]);
  });

  it("does not ask when a current copy exists, and re-evaluates only on a new copy", async () => {
    // Put the real globals back first: installFakePage() saves whatever is installed now.
    restoreGlobals();
    storedData = { configurations_validated: { version: VALIDATED_COPY_VERSION, configurations: [config] } };
    sentMessages = [];
    storageListeners = [];
    installFakePage();
    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=copy-present` as string);
    await new Promise((r) => setTimeout(r, 10));
    expect(sentMessages).toEqual([]);

    const listener = storageListeners[0] as (changes: Record<string, unknown>, area: string) => void;
    const before = storageGetCalls;
    listener({ library: { newValue: { schemaVersion: 1, configurations: [config] } } }, "local");
    await new Promise((r) => setTimeout(r, 10));
    expect(storageGetCalls - before).toBe(0);

    listener(
      { configurations_validated: { newValue: { version: VALIDATED_COPY_VERSION, configurations: [config] } } },
      "local"
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(storageGetCalls - before).toBe(1);
  });
});

describe("content script entry: teardown on extension update / reload", () => {
  const settle = () => new Promise((r) => setTimeout(r, 20));

  const titleAndBannerConfig = {
    id: "c-reload",
    name: "Reload Test",
    enabled: true,
    triggers: [{ type: "host", pattern: "app.labeler.test" }],
    extractions: [],
    transformations: [],
    actions: [
      { type: "browser-tab", mode: "prefix", text: "[PROD]" },
    ],
  };

  afterAll(() => {
    restoreGlobals();
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
    storedData = {};
  });

  it("ignores teardown events while extension context is valid, and tears down when invalidated", async () => {
    restoreGlobals();
    storedData = { configurations_validated: { version: VALIDATED_COPY_VERSION, configurations: [titleAndBannerConfig] } };
    storageListeners = [];
    windowListeners = [];
    navigationListeners = [];
    runtimeMessageListeners = [];
    installFakePage();

    // Give the fake document an event bus so __labeler_teardown__ can be dispatched and received.
    const docListeners = new Map<string, Set<() => void>>();
    const doc = g.document as AnyRecord;
    doc.addEventListener = (type: string, fn: () => void) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    };
    doc.removeEventListener = (type: string, fn: () => void) => {
      docListeners.get(type)?.delete(fn);
    };
    doc.dispatchEvent = (evt: { type: string }) => {
      for (const fn of [...(docListeners.get(evt.type) ?? [])]) fn();
      return true;
    };
    // Valid runtime ID for the first instance.
    ((g.chrome as AnyRecord).runtime as AnyRecord).id = "ext-instance-1";

    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=teardown-1` as string);
    await settle();
    expect(doc.title).toBe("[PROD] Dashboard");

    // Host page tries to spoof teardown while extension context is still valid: must be ignored.
    (doc.dispatchEvent as (e: { type: string }) => boolean)({ type: "__labeler_teardown__" });
    expect(doc.title).toBe("[PROD] Dashboard");

    // Simulate extension reload: old context becomes invalidated (runtime.id becomes undefined),
    // and a fresh isolated world (without __labelerContentLoaded) starts up.
    ((g.chrome as AnyRecord).runtime as AnyRecord).id = undefined;
    delete g.__labelerContentLoaded;

    // Dispatching teardown (as a newly injected content.js does before creating managers)
    // must synchronously restore the original title so the new instance never stacks prefixes.
    (doc.dispatchEvent as (e: { type: string }) => boolean)({ type: "__labeler_teardown__" });
    expect(doc.title).toBe("Dashboard");
    expect(docListeners.get("__labeler_teardown__")?.size ?? 0).toBe(0);
  });
});
