import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { TabIndicatorManager } from "./tab-title";

/**
 * The tab color swaps the page's favicons for a colored one and sets the theme-color meta tag.
 * clear() must put the page's own favicons and theme color back.
 */

class FakeElement {
  rel = "";
  href = "";
  type = "";
  name = "";
  content = "";
  textContent = "";
  sizes?: { value: string };
  private attrs = new Map<string, string>();
  tagName: string;
  private doc: FakeDocument;

  constructor(tagName: string, doc: FakeDocument) {
    this.tagName = tagName;
    this.doc = doc;
  }

  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  hasAttribute(name: string) {
    return this.attrs.has(name);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  remove() {
    this.doc.nodes = this.doc.nodes.filter((n) => n !== this);
  }
  getContext() {
    return null; // canvas: no 2D context, so the favicon data URL is "".
  }
}

/** Supports only the selectors that tab-title.ts uses. */
const SELECTORS: Record<string, (e: FakeElement) => boolean> = {
  title: (e) => e.tagName === "title",
  "link[rel*='icon']:not([data-labeler-colored-favicon='true'])": (e) =>
    e.tagName === "link" && e.rel.includes("icon") && e.getAttribute("data-labeler-colored-favicon") !== "true",
  "link[data-labeler-colored-favicon='true']": (e) =>
    e.tagName === "link" && e.getAttribute("data-labeler-colored-favicon") === "true",
  "meta[name='theme-color']": (e) => e.tagName === "meta" && e.name === "theme-color",
  "meta[data-labeler-theme-color='true']": (e) =>
    e.tagName === "meta" && e.getAttribute("data-labeler-theme-color") === "true",
};

class FakeDocument {
  title = "Page";
  nodes: FakeElement[] = [];
  head = {
    appendChild: (e: FakeElement) => {
      this.nodes.push(e);
      return e;
    },
    insertBefore: (e: FakeElement) => {
      this.nodes.unshift(e);
      return e;
    },
    firstChild: null,
  };

  createElement(tagName: string) {
    return new FakeElement(tagName, this);
  }
  querySelectorAll(selector: string) {
    const match = SELECTORS[selector];
    if (!match) throw new Error(`Fake DOM does not support selector: ${selector}`);
    return this.nodes.filter(match);
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  addLink(rel: string, href: string) {
    const link = this.createElement("link");
    link.rel = rel;
    link.href = href;
    this.nodes.push(link);
    return link;
  }
  addThemeColor(content: string) {
    const meta = this.createElement("meta");
    meta.name = "theme-color";
    meta.content = content;
    this.nodes.push(meta);
    return meta;
  }
}

const g = globalThis as unknown as Record<string, unknown>;
const saved: Record<string, unknown> = {};

describe("TabIndicatorManager tab color", () => {
  let doc: FakeDocument;

  beforeEach(() => {
    saved.document = g.document;
    saved.MutationObserver = g.MutationObserver;
    delete g.MutationObserver;
    doc = new FakeDocument();
    g.document = doc;
  });

  afterEach(() => {
    g.document = saved.document;
    if (saved.MutationObserver === undefined) delete g.MutationObserver;
    else g.MutationObserver = saved.MutationObserver;
  });

  it("replaces the page favicons with one colored favicon", () => {
    doc.addLink("icon", "https://site.test/favicon.ico");
    doc.addLink("apple-touch-icon", "https://site.test/touch.png");
    const m = new TabIndicatorManager();

    m.applyColor("#ef4444");

    const icons = doc.nodes.filter((n) => n.tagName === "link");
    expect(icons.length).toBe(1);
    expect(icons[0].getAttribute("data-testid")).toBe("tab-favicon");
    expect(icons[0].getAttribute("data-tab-color")).toBe("#ef4444");
    expect(m.getCurrentAppliedColor()).toBe("#ef4444");
  });

  it("restores the page favicons on clear", () => {
    doc.addLink("icon", "https://site.test/favicon.ico");
    const m = new TabIndicatorManager();
    m.applyColor("#ef4444");
    m.applyColor("#3b82f6"); // a second color must not lose the saved originals

    m.clear();

    const icons = doc.nodes.filter((n) => n.tagName === "link");
    expect(icons.map((l) => [l.rel, l.href])).toEqual([["icon", "https://site.test/favicon.ico"]]);
    expect(m.getCurrentAppliedColor()).toBeNull();
  });

  it("removes its own theme-color tag on clear when the page had none", () => {
    const m = new TabIndicatorManager();
    m.applyColor("#ef4444");
    expect(doc.querySelector("meta[name='theme-color']")?.content).toBe("#ef4444");

    m.clear();

    expect(doc.querySelector("meta[name='theme-color']")).toBeNull();
  });

  it("restores the page's own theme color on clear", () => {
    const pageMeta = doc.addThemeColor("#123456");
    const m = new TabIndicatorManager();
    m.applyColor("#ef4444");
    m.applyColor("#3b82f6");
    expect(pageMeta.content).toBe("#3b82f6");

    m.clear();

    expect(doc.nodes).toContain(pageMeta);
    expect(pageMeta.content).toBe("#123456");
    expect(pageMeta.hasAttribute("data-labeler-theme-color")).toBe(false);
  });
});
