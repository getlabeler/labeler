import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { TabIndicatorManager } from "./tab-title";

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
});
