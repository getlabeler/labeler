import { describe, expect, it, mock } from "bun:test";
import { recordPageData } from "../engine/context/page-context";
import { emptyReferencedKeys, type ReferencedKeys } from "../engine/pipeline/watched-keys";
import { createLiveValueWatcher, LIVE_CHECK_INTERVAL_MS } from "./live-values";

/** Fake timers, document and window, so each test drives the watcher step by step. */
function harness(
  initial: { local?: Record<string, string>; cookies?: Record<string, string>; title?: string } = {}
) {
  const state: { local: Record<string, string>; cookies: Record<string, string>; title?: string } = {
    local: { ...(initial.local ?? {}) },
    cookies: { ...(initial.cookies ?? {}) },
    title: initial.title,
  };
  const intervals = new Map<number, { fn: () => void; ms: number }>();
  let nextId = 1;
  const timers = {
    setInterval: mock((fn: () => void, ms: number) => {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id;
    }),
    clearInterval: mock((id: unknown) => {
      intervals.delete(id as number);
    }),
  };
  const tick = () => [...intervals.values()].forEach((t) => t.fn());

  const docListeners: Record<string, Array<() => void>> = {};
  const doc = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: (type: string, fn: () => void) => (docListeners[type] ??= []).push(fn),
    removeEventListener: (type: string, fn: () => void) => {
      docListeners[type] = (docListeners[type] ?? []).filter((f) => f !== fn);
    },
  };
  const winListeners: Record<string, Array<(e: Event) => void>> = {};
  const win = {
    addEventListener: (type: string, fn: (e: Event) => void) => (winListeners[type] ??= []).push(fn),
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      winListeners[type] = (winListeners[type] ?? []).filter((f) => f !== fn);
    },
  };
  const setVisibility = (v: DocumentVisibilityState) => {
    doc.visibilityState = v;
    (docListeners.visibilitychange ?? []).forEach((f) => f());
  };
  const storageEvent = (key: string | null) =>
    (winListeners.storage ?? []).forEach((f) => f({ key } as unknown as Event));

  const createReader = mock(() =>
    recordPageData({ localStorage: state.local, cookies: state.cookies, title: state.title })
  );
  const onChange = mock(() => {});
  const watcher = createLiveValueWatcher({
    createReader,
    onChange,
    doc: doc as unknown as Document,
    win: win as unknown as Window,
    timers,
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { state, watcher, timers, intervals, tick, setVisibility, storageEvent, createReader, onChange, flush };
}

const keys = (patch: Partial<Record<keyof ReferencedKeys, string[]>>): ReferencedKeys => {
  const k = emptyReferencedKeys();
  for (const [kind, list] of Object.entries(patch)) list?.forEach((key) => k[kind as keyof ReferencedKeys].add(key));
  return k;
};

describe("live value watcher", () => {
  it("runs no timer without watched keys", () => {
    const h = harness();
    h.watcher.update(emptyReferencedKeys());
    expect(h.timers.setInterval).not.toHaveBeenCalled();
    expect(h.watcher.isTimerRunning()).toBe(false);
  });

  it("checks every 1000 ms and evaluates only when a value changes", async () => {
    const h = harness({ local: { ws: "a" } });
    h.watcher.update(keys({ localStorage: ["ws"] }));
    expect(h.timers.setInterval).toHaveBeenCalledTimes(1);
    expect([...h.intervals.values()][0].ms).toBe(LIVE_CHECK_INTERVAL_MS);

    h.tick();
    h.tick();
    await h.flush();
    expect(h.onChange).not.toHaveBeenCalled();

    h.state.local.ws = "b";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("evaluates when a value appears or disappears", async () => {
    const h = harness({ cookies: { acc: "std" } });
    h.watcher.update(keys({ localStorage: ["ws"], cookie: ["acc"] }));
    h.state.local.ws = "new";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);

    h.watcher.update(keys({ localStorage: ["ws"], cookie: ["acc"] }));
    delete h.state.cookies.acc;
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(2);
  });

  it("uses the evaluation's values as the baseline", async () => {
    const h = harness({ local: { ws: "now" } });
    // The evaluation saw "old"; the store already holds "now", so the first check evaluates again.
    h.watcher.update(keys({ localStorage: ["ws"] }), () => "old");
    expect(h.createReader).not.toHaveBeenCalled();
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("pauses while hidden and checks at once when visible again", async () => {
    const h = harness({ local: { ws: "a" } });
    h.watcher.update(keys({ localStorage: ["ws"] }));
    h.setVisibility("hidden");
    expect(h.watcher.isTimerRunning()).toBe(false);
    const readsWhileHidden = h.createReader.mock.calls.length;
    h.state.local.ws = "b";
    h.tick();
    expect(h.createReader.mock.calls.length).toBe(readsWhileHidden);

    h.setVisibility("visible");
    expect(h.watcher.isTimerRunning()).toBe(true);
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("does not start a timer while hidden", () => {
    const h = harness();
    h.setVisibility("hidden");
    h.watcher.update(keys({ localStorage: ["ws"] }));
    expect(h.watcher.isTimerRunning()).toBe(false);
  });

  it("checks at once on a storage event for a watched key or a clear()", async () => {
    const h = harness({ local: { ws: "a" } });
    h.watcher.update(keys({ localStorage: ["ws"] }));
    const before = h.createReader.mock.calls.length;
    h.storageEvent("other");
    expect(h.createReader.mock.calls.length).toBe(before);

    h.state.local.ws = "b";
    h.storageEvent("ws");
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);

    h.watcher.update(keys({ localStorage: ["ws"] }));
    h.state.local = {};
    h.storageEvent(null);
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(2);
  });

  it("never throws when a read throws", async () => {
    const h = harness();
    h.watcher.update(keys({ localStorage: ["ws"] }), () => "a");
    h.createReader.mockImplementation(() => {
      throw new Error("blocked");
    });
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(() => h.tick()).not.toThrow();
    } finally {
      console.warn = warn;
    }
    h.createReader.mockImplementation(() => ({
      metaName: () => null,
      title: () => null,
      metaProperty: () => null,
      cookie: () => null,
      sessionStorage: () => null,
      localStorage: () => {
        throw new DOMException("denied", "SecurityError");
      },
    }));
    expect(() => h.tick()).not.toThrow();
    await h.flush();
    // A throwing read counts as null, which differs from "a".
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("stops the timer when the watched keys become empty, and on stop()", () => {
    const h = harness();
    h.watcher.update(keys({ cookie: ["acc"] }));
    expect(h.watcher.isTimerRunning()).toBe(true);
    h.watcher.update(emptyReferencedKeys());
    expect(h.watcher.isTimerRunning()).toBe(false);
    h.watcher.update(keys({ cookie: ["acc"] }));
    h.watcher.stop();
    expect(h.watcher.isTimerRunning()).toBe(false);
  });
});

describe("live value watcher with meta keys (specs/02-extract/meta-tag)", () => {
  /** A harness whose reader serves meta elements from a mutable record. */
  function metaHarness(initial: Record<string, string>) {
    const meta: Record<string, string> = { ...initial };
    const h = harness();
    h.createReader.mockImplementation(() => recordPageData({ metaName: meta }));
    return { ...h, meta };
  }

  it("runs a check timer and reports a changed meta value", async () => {
    const h = metaHarness({ "user-login": "octocat" });
    h.watcher.update(keys({ metaName: ["user-login"] }));
    expect(h.watcher.isTimerRunning()).toBe(true);
    h.tick();
    await h.flush();
    expect(h.onChange).not.toHaveBeenCalled();
    h.meta["user-login"] = "hubot";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("reports a meta element that disappears", async () => {
    const h = metaHarness({ "user-login": "octocat" });
    h.watcher.update(keys({ metaName: ["user-login"] }));
    delete h.meta["user-login"];
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("a storage event with the same key name does not check meta keys", async () => {
    const h = metaHarness({ "user-login": "octocat" });
    h.watcher.update(keys({ metaName: ["user-login"] }));
    const reads = h.createReader.mock.calls.length;
    h.storageEvent("user-login");
    await h.flush();
    expect(h.createReader.mock.calls.length).toBe(reads);
  });
});

describe("storage events and meta-only watchers", () => {
  it("a clear() event from another tab does not check when only meta keys are watched", async () => {
    const h = harness();
    h.createReader.mockImplementation(() => recordPageData({ metaName: { "user-login": "octocat" } }));
    h.watcher.update(keys({ metaName: ["user-login"] }));
    const reads = h.createReader.mock.calls.length;
    h.storageEvent(null);
    await h.flush();
    expect(h.createReader.mock.calls.length).toBe(reads);
  });

  it("a clear() event still checks when a storage key is watched", async () => {
    const h = harness({ local: { ws: "a" } });
    h.watcher.update(keys({ localStorage: ["ws"], metaName: ["user-login"] }));
    const reads = h.createReader.mock.calls.length;
    h.storageEvent(null);
    await h.flush();
    expect(h.createReader.mock.calls.length).toBe(reads + 1);
  });
});

describe("live values: meta property keys and empty values", () => {
  function metaHarness2(state: { name: Record<string, string>; property: Record<string, string> }) {
    const h = harness();
    h.createReader.mockImplementation(() => recordPageData({ metaName: state.name, metaProperty: state.property }));
    return h;
  }

  it("watches metaProperty keys", async () => {
    const state = { name: {}, property: { "og:site_name": "Acme" } as Record<string, string> };
    const h = metaHarness2(state);
    h.watcher.update(keys({ metaProperty: ["og:site_name"] }));
    expect(h.watcher.isTimerRunning()).toBe(true);
    state.property["og:site_name"] = "Globex";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("an empty value and a missing element are different values", async () => {
    const state = { name: { "user-login": "" } as Record<string, string>, property: {} };
    const h = metaHarness2(state);
    h.watcher.update(keys({ metaName: ["user-login"] }));
    delete state.name["user-login"];
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
    h.watcher.update(keys({ metaName: ["user-login"] }));
    state.name["user-login"] = "";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(2);
  });
});

// specs/02-extract/title/spec.md rule 6 and specs/02-extract/live-values/spec.md §1.3.
describe("live value watcher: page title", () => {
  const TITLE = "document.title";

  it("runs no timer for the title alone", () => {
    const h = harness({ title: "A – Prod – Google Cloud console" });
    h.watcher.update(keys({ title: [TITLE] }));
    expect(h.watcher.isTimerRunning()).toBe(false);
  });

  it("a title change runs one check at once and evaluates on a new value", async () => {
    const h = harness({ title: "Prod" });
    h.watcher.update(keys({ title: [TITLE] }));
    h.state.title = "Dev";
    h.watcher.titleChanged();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("a title change to the same value evaluates nothing", async () => {
    const h = harness({ title: "Prod" });
    h.watcher.update(keys({ title: [TITLE] }));
    h.watcher.titleChanged();
    await h.flush();
    expect(h.onChange).not.toHaveBeenCalled();
  });

  it("a title change checks also while the tab is hidden", async () => {
    const h = harness({ title: "Prod" });
    h.watcher.update(keys({ title: [TITLE] }));
    h.setVisibility("hidden");
    h.state.title = "Dev";
    h.watcher.titleChanged();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("a title change reads nothing when the title is not watched", () => {
    const h = harness({ local: { ws: "a" }, title: "Prod" });
    h.watcher.update(keys({ localStorage: ["ws"] }));
    h.createReader.mockClear();
    h.watcher.titleChanged();
    expect(h.createReader).not.toHaveBeenCalled();
  });

  it("the timer also reads the title when other keys are watched", async () => {
    const h = harness({ local: { ws: "a" }, title: "Prod" });
    h.watcher.update(keys({ localStorage: ["ws"], title: [TITLE] }));
    expect(h.watcher.isTimerRunning()).toBe(true);
    h.state.title = "Dev";
    h.tick();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });

  it("a storage event never checks because of the title", () => {
    const h = harness({ title: "Prod" });
    h.watcher.update(keys({ title: [TITLE] }));
    h.createReader.mockClear();
    h.storageEvent(null);
    expect(h.createReader).not.toHaveBeenCalled();
  });

  // Code review (Gemini 2 and 6, Sonnet 3 and 7): subscribe only while watched; one read.
  it("subscribes to title changes only while the title is watched, and not after stop()", () => {
    let subscribed = 0;
    let unsubscribed = 0;
    let listener: (() => void) | null = null;
    const watcher = createLiveValueWatcher({
      createReader: () => recordPageData({ title: "Prod" }),
      onChange: () => {},
      doc: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} } as unknown as Document,
      win: { addEventListener() {}, removeEventListener() {} } as unknown as Window,
      timers: { setInterval: () => 1, clearInterval: () => {} },
      subscribeTitle: (fn) => {
        subscribed++;
        listener = fn;
        return () => {
          unsubscribed++;
          listener = null;
        };
      },
    });
    watcher.update(keys({ localStorage: ["ws"] }));
    expect(subscribed).toBe(0);
    watcher.update(keys({ title: [TITLE] }));
    watcher.update(keys({ title: [TITLE] }));
    expect(subscribed).toBe(1);
    expect(listener).not.toBeNull();
    watcher.update(keys({ localStorage: ["ws"] }));
    expect(unsubscribed).toBe(1);
    watcher.update(keys({ title: [TITLE] }));
    watcher.stop();
    expect(subscribed).toBe(2);
    expect(unsubscribed).toBe(2);
    expect(listener).toBeNull();
  });

  it("a title change on a hidden tab reads only the title, not other watched keys", async () => {
    const h = harness({ cookies: { env: "a" }, title: "Prod" });
    h.watcher.update(keys({ cookie: ["env"], title: [TITLE] }));
    h.setVisibility("hidden");
    h.state.cookies.env = "b"; // a cookie change while hidden waits for the visible check
    h.watcher.titleChanged();
    await h.flush();
    expect(h.onChange).not.toHaveBeenCalled();
    h.state.title = "Dev";
    h.watcher.titleChanged();
    await h.flush();
    expect(h.onChange).toHaveBeenCalledTimes(1);
  });
});
