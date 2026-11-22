import { describe, it, expect, beforeAll, afterAll } from "bun:test";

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
let windowListeners: Array<{ type: string }> = [];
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
    addEventListener: (type: string) => {
      windowListeners.push({ type });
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
      local: { get: async () => ({}) },
      onChanged: {
        addListener: (fn: unknown) => {
          storageListeners.push(fn);
        },
        removeListener: () => {},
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

    // Simulate the background running `content.js` again in the same isolated world.
    await import(/* cache-busted: fresh module instance */ `./index.ts?labeler-run=2` as string);
    await new Promise((r) => setTimeout(r, 10));
  });

  afterAll(() => {
    restoreGlobals();
    storageListeners = [];
    windowListeners = [];
  });

  it("first run installs the hooks once", () => {
    expect(pushStateAfterFirst).not.toBe(originalPushState);
    expect(replaceStateAfterFirst).not.toBe(originalReplaceState);
    expect(storageAfterFirst).toBe(1);
    expect(popstateAfterFirst).toBe(1);
  });

  it("second run does not wrap history.pushState / replaceState again", () => {
    expect((g.history as AnyRecord).pushState).toBe(pushStateAfterFirst);
    expect((g.history as AnyRecord).replaceState).toBe(replaceStateAfterFirst);
  });

  it("second run does not register another storage change listener", () => {
    expect(storageListeners.length).toBe(1);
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
