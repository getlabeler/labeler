import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { IndicatorRenderer } from "./renderer";
import { resolveActionToBanner } from "../engine/actions/banner-resolver";
import type { Configuration } from "../schema/configuration";
import type { PageEvaluationContext } from "../engine/context/page-context";

type AnyRecord = Record<string, unknown>;

interface FakeEl {
  tagName: string;
  id: string;
  className: string;
  textContent: string;
  style: Record<string, string> & { setProperty(k: string, v: string): void };
  attributes: Record<string, string>;
  children: FakeEl[];
  shadow?: FakeEl;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  appendChild(child: FakeEl): FakeEl;
  attachShadow(): FakeEl;
  querySelector(sel: string): FakeEl | null;
  querySelectorAll(sel: string): FakeEl[];
  getBoundingClientRect(): { width: number; height: number };
  getElementsByTagName(tagName?: string): FakeEl[];
  remove(): void;
}

function makeFakeEl(tag: string): FakeEl {
  const styleProps: Record<string, string> = {};
  const style = Object.assign(styleProps, {
    setProperty(k: string, v: string) {
      styleProps[k] = v;
    },
    getPropertyValue(k: string) {
      return styleProps[k] ?? "";
    },
    getPropertyPriority() {
      return "";
    },
    removeProperty(k: string) {
      delete styleProps[k];
    },
  });
  const el: FakeEl = {
    tagName: tag.toUpperCase(),
    id: "",
    className: "",
    textContent: "",
    style,
    attributes: {},
    children: [],
    setAttribute(name: string, value: string) {
      el.attributes[name] = value;
    },
    getAttribute(name: string) {
      return el.attributes[name] ?? null;
    },
    appendChild(child: FakeEl) {
      el.children.push(child);
      return child;
    },
    attachShadow() {
      el.shadow = makeFakeEl("shadow-root");
      return el.shadow;
    },
    querySelector(sel: string) {
      return el.querySelectorAll(sel)[0] ?? null;
    },
    querySelectorAll(sel: string) {
      const results: FakeEl[] = [];
      const visit = (node: FakeEl) => {
        for (const child of node.children) {
          if (sel === ".labeler-container" && child.className === "labeler-container") results.push(child);
          else if (sel === ".labeler-diagonal-banner" && child.className === "labeler-diagonal-banner") results.push(child);
          else if (sel === '[data-labeler-banner="top"]' && child.attributes["data-labeler-banner"] === "top") results.push(child);
          visit(child);
        }
      };
      visit(el);
      return results;
    },
    getBoundingClientRect() {
      return { width: 1000, height: 32 };
    },
    getElementsByTagName() {
      return [];
    },
    remove() {},
  };
  return el;
}

const g = globalThis as unknown as AnyRecord;
const saved: AnyRecord = {};

const conf: Configuration = {
  id: "c1",
  name: "Test Conf",
  enabled: true,
  triggers: [{ type: "host", pattern: "example.com" }],
};

const ctx: PageEvaluationContext = {
  hostname: "example.com",
  pathname: "/",
  search: "",
  href: "https://example.com/",
};

describe("IndicatorRenderer: v1 page-border.style & banner.textSize wiring", () => {
  let rootHost: FakeEl | null = null;

  beforeEach(() => {
    saved.document = g.document;
    saved.window = g.window;
    saved.getComputedStyle = g.getComputedStyle;
    rootHost = null;
    const docEl = makeFakeEl("html");
    const body = makeFakeEl("body");
    g.document = {
      documentElement: {
        ...docEl,
        appendChild(child: FakeEl) {
          rootHost = child;
          return child;
        },
      },
      body,
      visibilityState: "visible",
      getElementById: () => null,
      createElement: (tag: string) => makeFakeEl(tag),
      contains: () => true,
      addEventListener() {},
      removeEventListener() {},
    };
    const computed = () => ({ marginTop: "0px" });
    g.getComputedStyle = computed;
    g.window = {
      addEventListener() {},
      removeEventListener() {},
      getComputedStyle: computed,
    };
  });

  afterEach(() => {
    g.document = saved.document;
    g.window = saved.window;
    if (saved.getComputedStyle === undefined) delete g.getComputedStyle;
    else g.getComputedStyle = saved.getComputedStyle;
  });

  it("applies borderStyle (solid, dashed, double) to page-border elements", () => {
    const renderer = new IndicatorRenderer();
    const resolved = [
      resolveActionToBanner({ type: "page-border", style: "dashed", width: 6, color: "#ff0000" }, conf, ctx)!,
      resolveActionToBanner({ type: "page-border", style: "double", width: 4 }, conf, ctx)!,
      resolveActionToBanner({ type: "page-border" }, conf, ctx)!,
    ];
    renderer.render(resolved);

    const container = rootHost?.shadow?.querySelector(".labeler-container");
    expect(container?.children).toHaveLength(3);
    expect(container?.children[0].style.borderStyle).toBe("dashed");
    expect(container?.children[0].style.borderWidth).toBe("6px");
    expect(container?.children[1].style.borderStyle).toBe("double");
    expect(container?.children[2].style.borderStyle).toBe("solid");
  });

  it("applies banner.textSize and corner-badge.textSize to rendered DOM elements", () => {
    const renderer = new IndicatorRenderer();
    const resolved = [
      resolveActionToBanner({ type: "banner", position: "top", text: "TOP", textSize: 18 }, conf, ctx)!,
      resolveActionToBanner({ type: "banner", position: "bottom", text: "BOT" }, conf, ctx)!,
      resolveActionToBanner({ type: "corner-badge", text: "BADGE", textSize: 15 }, conf, ctx)!,
    ];
    renderer.render(resolved);

    const container = rootHost?.shadow?.querySelector(".labeler-container");
    expect(container?.children).toHaveLength(3);
    expect(container?.children[0].style.fontSize).toBe("18px");
    expect(container?.children[1].style.fontSize).toBe("14px");
    expect(container?.children[2].style.fontSize).toBe("15px");
  });
});
