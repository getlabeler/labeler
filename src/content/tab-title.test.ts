import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { computeSequentialTitle, TabIndicatorManager } from "./tab-title";

/**
 * SPA routing changes `document.title` without a reload. The tab action must use the page's
 * current title as its base, and clearing it must not restore an older route's title.
 */

const g = globalThis as unknown as Record<string, unknown>;
const saved: Record<string, unknown> = {};

function installFakeDocument(initialTitle: string): { title: string } {
  saved.document = g.document;
  saved.MutationObserver = g.MutationObserver;
  // No MutationObserver: these tests cover apply/clear only, independent of observer timing.
  delete g.MutationObserver;
  const doc = {
    title: initialTitle,
    head: { appendChild: (c: unknown) => c },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ textContent: "" }),
  };
  g.document = doc;
  return doc;
}

describe("TabIndicatorManager with SPA title changes", () => {
  let doc: { title: string };
  const prefix = [{ text: "[PROD]", mode: "prefix" as const }];

  beforeEach(() => {
    doc = installFakeDocument("Cloud Portal - /dashboard");
  });

  afterEach(() => {
    g.document = saved.document;
    if (saved.MutationObserver === undefined) delete g.MutationObserver;
    else g.MutationObserver = saved.MutationObserver;
  });

  it("applies the prefix to the page's current title, not the title captured at start", () => {
    const m = new TabIndicatorManager();
    doc.title = "Cloud Portal - /org/alpha/env/prod"; // page routed before the action applies
    m.apply(prefix);
    expect(doc.title).toBe("[PROD] Cloud Portal - /org/alpha/env/prod");
  });

  it("re-applying with an unchanged title does not stack the prefix", () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    m.apply(prefix);
    expect(doc.title).toBe("[PROD] Cloud Portal - /dashboard");
  });

  it("does not write the title again when the tab actions and the title are unchanged", () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    let writes = 0;
    let value = doc.title;
    Object.defineProperty(doc, "title", {
      get: () => value,
      set: (v: string) => {
        writes++;
        value = v;
      },
      configurable: true,
    });
    m.apply([{ ...prefix[0] }]);
    expect(writes).toBe(0);
  });

  it("treats a title that the browser trimmed as unchanged", () => {
    doc.title = "";
    const empty = doc;
    const m = new TabIndicatorManager();
    m.apply(prefix); // computes "[PROD] " with a trailing space
    let writes = 0;
    let value = empty.title.trim(); // the browser strips the space
    Object.defineProperty(empty, "title", {
      get: () => value,
      set: (v: string) => {
        writes++;
        value = v.trim();
      },
      configurable: true,
    });
    m.apply(prefix);
    expect(writes).toBe(0);
  });

  it("clear keeps a title the page set after the prefix was applied", () => {
    doc.title = "Cloud Portal - /home";
    const m = new TabIndicatorManager();
    doc.title = "Cloud Portal - /org/alpha/env/prod";
    m.apply(prefix);
    doc.title = "Cloud Portal - /dashboard"; // page routed away
    m.clear();
    expect(doc.title).toBe("Cloud Portal - /dashboard");
  });

  it("clear restores the original title when the page did not change it", () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    m.clear();
    expect(doc.title).toBe("Cloud Portal - /dashboard");
  });

  it("clear and destroy restore an empty original title instead of leaving the prefix behind", () => {
    doc.title = "";
    const m = new TabIndicatorManager();
    m.apply(prefix);
    expect(doc.title).toBe("[PROD] ");
    m.destroy();
    expect(doc.title).toBe("");
  });

  it("re-applying within 100 ms after clear cancels the stale clear timer and does not stack", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    m.clear();
    expect(doc.title).toBe("Cloud Portal - /dashboard");
    m.apply(prefix);
    expect(doc.title).toBe("[PROD] Cloud Portal - /dashboard");
    // Wait past the 100 ms settle window; the canceled clear timer must not wipe currentAppliedTitle.
    await new Promise((r) => setTimeout(r, 130));
    m.apply(prefix);
    expect(doc.title).toBe("[PROD] Cloud Portal - /dashboard");
  });
});

/**
 * The title observer, with a fake DOM that behaves like the browser where it matters:
 * `document.title` reads back trimmed and collapsed, and the MutationObserver delivers one
 * callback per microtask, after all synchronous writes (so Labeler's `document.title` and
 * `<title>` writes arrive as one batch).
 */
describe("TabIndicatorManager title observer", () => {
  let raw = "";
  let writes = 0;
  const callbacks: Array<() => void> = [];
  const pending = new Set<() => void>();

  function notify(): void {
    for (const cb of callbacks) {
      if (pending.has(cb)) continue;
      pending.add(cb);
      queueMicrotask(() => {
        pending.delete(cb);
        cb();
      });
    }
  }

  const doc = () => g.document as { title: string };
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const prefix = [{ text: "[ADM]", mode: "prefix" as const }];

  beforeEach(() => {
    saved.document = g.document;
    saved.MutationObserver = g.MutationObserver;
    raw = "Iso";
    writes = 0;
    callbacks.length = 0;
    const titleEl = {
      get textContent() {
        return raw;
      },
      set textContent(v: string) {
        raw = v;
        notify();
      },
    };
    g.document = {
      get title() {
        // HTML "strip and collapse ASCII whitespace": &nbsp; and U+3000 stay as they are.
        return raw.replace(/[\t\n\f\r ]+/g, " ").replace(/^ | $/g, "");
      },
      set title(v: string) {
        writes++;
        raw = v;
        notify();
      },
      head: { appendChild: (c: unknown) => c },
      documentElement: {},
      querySelector: (s: string) => (s === "title" ? titleEl : null),
      querySelectorAll: () => [],
      createElement: () => ({}),
    };
    g.MutationObserver = class {
      constructor(cb: () => void) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
    };
  });

  afterEach(() => {
    g.document = saved.document;
    if (saved.MutationObserver === undefined) delete g.MutationObserver;
    else g.MutationObserver = saved.MutationObserver;
  });

  it("labels the page's second title when the page sets the title twice in a row", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    await sleep(150);
    doc().title = "Loading...";
    await flush(); // the observer re-applies the label
    expect(doc().title).toBe("[ADM] Loading...");
    doc().title = "Final"; // right after Labeler's own write
    await sleep(300);
    expect(doc().title).toBe("[ADM] Final");
  });

  it("labels a page title set in the same task as apply()", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    doc().title = "Fast"; // before the observer has run for Labeler's own write
    await sleep(300);
    expect(doc().title).toBe("[ADM] Fast");
  });

  it("does not stack the label from its own write", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    await sleep(300);
    expect(doc().title).toBe("[ADM] Iso");
  });

  it("does not stack a label whose text has repeated whitespace", async () => {
    const m = new TabIndicatorManager();
    m.apply([{ text: "[ADM]  x", mode: "prefix" }]);
    await sleep(150);
    m.apply([{ text: "[ADM]  x", mode: "prefix", labelName: "changed" }]); // new tab actions
    await sleep(150);
    expect(doc().title).toBe("[ADM] x Iso");
  });

  it("treats &nbsp; and U+3000 in the page title as part of the title", async () => {
    raw = "Acme\u00A0Corp\u3000Home";
    const m = new TabIndicatorManager();
    m.apply(prefix);
    await sleep(150);
    expect(doc().title).toBe("[ADM] Acme\u00A0Corp\u3000Home");
    expect(m.getOriginalTitle()).toBe("Acme\u00A0Corp\u3000Home");
    m.apply([{ ...prefix[0], labelName: "changed" }]); // new tab actions: no stacking
    await sleep(150);
    expect(doc().title).toBe("[ADM] Acme\u00A0Corp\u3000Home");
    m.clear();
    expect(doc().title).toBe("Acme\u00A0Corp\u3000Home");
  });

  /** The page puts its title back on every change. Capped, so a looping fix fails instead of hanging. */
  function fightBack(title: string): void {
    let resets = 0;
    callbacks.push(() => {
      if (doc().title !== title && resets++ < 500) doc().title = title;
    });
  }

  it("stops re-applying after 10 re-applies in 1 second and logs one warning", async () => {
    const warnings: unknown[] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    try {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await sleep(150);
      fightBack("Mine");
      writes = 0;
      doc().title = "Mine";
      await sleep(300);
      // 1 page write + 10 Labeler re-applies + 10 page resets. The 11th change is not re-applied.
      expect(writes).toBe(21);
      expect(doc().title).toBe("Mine");
      expect(warnings.length).toBe(1);
    } finally {
      console.warn = originalWarn;
    }
  });

  it("re-applies again after an evaluation calls apply() following a pause", async () => {
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await sleep(150);
      let fighting = true;
      let resets = 0;
      callbacks.push(() => {
        if (fighting && doc().title !== "Mine" && resets++ < 500) doc().title = "Mine";
      });
      doc().title = "Mine";
      await sleep(50); // paused now, well inside the 1 s window
      fighting = false;
      m.apply(prefix); // an evaluation (for example SPA navigation)
      await flush();
      expect(doc().title).toBe("[ADM] Mine");
      doc().title = "Order #42"; // one normal title change, still inside the same 1 s
      await flush();
      expect(doc().title).toBe("[ADM] Order #42");
    } finally {
      console.warn = originalWarn;
    }
  });

  it("does not pause for title changes spread over more than 1 second", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    for (let i = 0; i < 12; i++) {
      await sleep(120);
      doc().title = `Route ${i}`;
      await flush();
    }
    expect(doc().title).toBe("[ADM] Route 11");
  });

  it("allows at most 10 re-applies in any 1 second, also across a window edge", async () => {
    const originalWarn = console.warn;
    const originalNow = Date.now;
    console.warn = () => {};
    let clock = 0;
    Date.now = () => clock;
    try {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await flush();
      doc().title = "Start"; // one re-apply at t = 0
      await flush();
      clock = 950;
      // The page puts its title back 10 ms after each change: re-applies at 950, 960, ...
      let resets = 0;
      callbacks.push(() => {
        if (doc().title !== "Mine" && resets++ < 500) {
          clock += 10;
          doc().title = "Mine";
        }
      });
      writes = 0;
      doc().title = "Mine";
      await flush();
      await sleep(50);
      // Any 1 second holds at most 10 re-applies: 1 page write + 10 re-applies + 10 resets.
      // A fixed window that restarts at t = 1000 lets 15 re-applies through.
      expect(writes).toBe(21);
    } finally {
      console.warn = originalWarn;
      Date.now = originalNow;
    }
  });

  it("does not re-apply the label after clear()", async () => {
    const m = new TabIndicatorManager();
    m.apply(prefix);
    await sleep(150);
    m.clear();
    doc().title = "After";
    await sleep(300);
    expect(doc().title).toBe("After");
  });

  // specs/02-extract/title/spec.md: the page's own title, never Labeler's tab label.
  describe("page title for title extraction", () => {
    it("is the document title when no label is applied", () => {
      raw = "  Home \t – Acme ";
      const m = new TabIndicatorManager();
      expect(m.getPageTitle()).toBe("Home – Acme");
    });

    it.each([
      ["prefix", "[ADM] Iso"],
      ["suffix", "Iso [ADM]"],
      ["replace", "[ADM]"],
    ] as const)("never contains a %s label", async (mode, shown) => {
      const m = new TabIndicatorManager();
      m.apply([{ text: "[ADM]", mode }]);
      await flush();
      expect(doc().title).toBe(shown);
      expect(m.getPageTitle()).toBe("Iso");
    });

    it("is the page's new title after the page changes it under a label", async () => {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await flush();
      doc().title = "Next";
      await flush();
      expect(doc().title).toBe("[ADM] Next");
      expect(m.getPageTitle()).toBe("Next");
    });

    it("is null when the only title is the one Labeler made for a page without a title", async () => {
      raw = "";
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await flush();
      expect(doc().title).toBe("[ADM]");
      expect(m.getPageTitle()).toBeNull();
    });

    it("is null for an empty page title", () => {
      raw = "  ";
      expect(new TabIndicatorManager().getPageTitle()).toBeNull();
    });

    it("reports a page title change without a label", async () => {
      const m = new TabIndicatorManager();
      let calls = 0;
      m.onPageTitleChange(() => calls++);
      doc().title = "Next";
      await flush();
      expect(calls).toBe(1);
    });

    it("reports a page title change under a label once, not Labeler's own re-apply", async () => {
      const m = new TabIndicatorManager();
      let calls = 0;
      m.onPageTitleChange(() => calls++);
      m.apply(prefix);
      await sleep(50);
      expect(calls).toBe(0); // Labeler's own write
      doc().title = "Next";
      await sleep(50);
      expect(doc().title).toBe("[ADM] Next");
      expect(calls).toBe(1);
    });

    it("does not report when clear() puts the page title back", async () => {
      const m = new TabIndicatorManager();
      let calls = 0;
      m.onPageTitleChange(() => calls++);
      m.apply(prefix);
      await flush();
      m.clear();
      await flush();
      expect(doc().title).toBe("Iso");
      expect(calls).toBe(0);
    });

    // Code review (Gemini, finding 1): the page clears its title under a label. The next
    // evaluation used the stale base, so the old page title came back and the title
    // extraction flipped between the default and the old value.
    it("is null after the page clears its title under a label, also after the next evaluation", async () => {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await flush();
      doc().title = "";
      await flush();
      expect(m.getPageTitle()).toBeNull();
      m.apply([{ text: "[unknown]", mode: "prefix" }]); // the live evaluation with the default value
      await flush();
      expect(doc().title).toBe("[unknown]");
      expect(m.getPageTitle()).toBeNull();
    });

    it("clear() after the page cleared its title does not bring the old title back", async () => {
      const m = new TabIndicatorManager();
      m.apply(prefix);
      await flush();
      doc().title = "";
      await flush();
      m.clear();
      expect(doc().title).toBe("");
    });

    it("a listener that throws never reaches the page", async () => {
      const m = new TabIndicatorManager();
      const warn = console.warn;
      console.warn = () => {};
      try {
        m.onPageTitleChange(() => {
          throw new Error("boom");
        });
        doc().title = "Next";
        await flush();
      } finally {
        console.warn = warn;
      }
      expect(m.getPageTitle()).toBe("Next");
    });
  });
});

describe("computeSequentialTitle defaults", () => {
  it("defaults omitted mode to prefix (ACTION_DEFAULTS['browser-tab'].mode)", () => {
    expect(computeSequentialTitle("Dashboard", [{ text: "[PROD]" }])).toBe("[PROD] Dashboard");
    expect(computeSequentialTitle("Dashboard", [{ text: "[PROD] " }])).toBe("[PROD] Dashboard");
  });

  it("supports suffix and replace modes", () => {
    expect(computeSequentialTitle("Dashboard", [{ text: "[STG]", mode: "suffix" }])).toBe("Dashboard [STG]");
    expect(computeSequentialTitle("Dashboard", [{ text: "PROD", mode: "replace" }])).toBe("PROD");
  });
});
