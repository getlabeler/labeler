import { describe, expect, test } from "bun:test";
import { PageShift, addPixels, isPinnedUnderBanner, parsePixels } from "./page-shift";

/** Minimal inline style store with the CSSStyleDeclaration methods PageShift uses. */
class FakeStyle {
  private props = new Map<string, { value: string; priority: string }>();
  getPropertyValue(name: string) {
    return this.props.get(name)?.value ?? "";
  }
  getPropertyPriority(name: string) {
    return this.props.get(name)?.priority ?? "";
  }
  setProperty(name: string, value: string, priority = "") {
    this.props.set(name, { value, priority });
  }
  removeProperty(name: string) {
    const old = this.getPropertyValue(name);
    this.props.delete(name);
    return old;
  }
}

type FakeEl = {
  style: FakeStyle;
  computed: { position: string; top: string; paddingTop: string };
  children: FakeEl[];
  getElementsByTagName: (tag: string) => FakeEl[];
  isConnected: boolean;
};

function el(computed: Partial<FakeEl["computed"]> = {}, children: FakeEl[] = []): FakeEl {
  const node: FakeEl = {
    style: new FakeStyle(),
    computed: { position: "static", top: "auto", paddingTop: "0px", ...computed },
    children,
    isConnected: true,
    getElementsByTagName: () => {
      const out: FakeEl[] = [];
      const walk = (n: FakeEl) => n.children.forEach((c) => (out.push(c), walk(c)));
      walk(node);
      return out;
    },
  };
  return node;
}

function setup(children: FakeEl[], bodyComputed: Partial<FakeEl["computed"]> = {}) {
  const body = el(bodyComputed, children);
  const doc = { body, defaultView: null } as unknown as Document;
  const shift = new PageShift(doc, (e) => (e as unknown as FakeEl).computed as CSSStyleDeclaration);
  return { body, shift };
}

describe("page-shift helpers", () => {
  test("addPixels adds the offset to a length", () => {
    expect(addPixels("0px", 28)).toBe("28px");
    expect(addPixels("", 28)).toBe("28px");
    expect(addPixels("60px", 28)).toBe("calc(60px + 28px)");
  });

  test("parsePixels reads px values only", () => {
    expect(parsePixels("12px")).toBe(12);
    expect(parsePixels("0.5px")).toBe(0.5);
    expect(parsePixels("auto")).toBeUndefined();
    expect(parsePixels("10%")).toBeUndefined();
  });

  test("isPinnedUnderBanner matches fixed and sticky elements near the top", () => {
    expect(isPinnedUnderBanner("fixed", "0px", 28)).toBe(true);
    expect(isPinnedUnderBanner("sticky", "10px", 28)).toBe(true);
    expect(isPinnedUnderBanner("fixed", "28px", 28)).toBe(false);
    expect(isPinnedUnderBanner("fixed", "auto", 28)).toBe(false);
    expect(isPinnedUnderBanner("absolute", "0px", 28)).toBe(false);
    expect(isPinnedUnderBanner("static", "0px", 28)).toBe(false);
  });
});

describe("PageShift", () => {
  test("adds the offset to body top padding and to fixed headers", () => {
    const header = el({ position: "fixed", top: "0px" });
    const content = el();
    const { body, shift } = setup([header, content], { paddingTop: "60px" });

    shift.apply(28);

    expect(body.style.getPropertyValue("padding-top")).toBe("calc(60px + 28px)");
    expect(body.style.getPropertyPriority("padding-top")).toBe("important");
    expect(header.style.getPropertyValue("top")).toBe("28px");
    expect(content.style.getPropertyValue("top")).toBe("");
    expect(shift.currentOffset).toBe(28);
  });

  test("shifts nested sticky elements", () => {
    const sticky = el({ position: "sticky", top: "4px" });
    const { shift } = setup([el({}, [sticky])]);
    shift.apply(30);
    expect(sticky.style.getPropertyValue("top")).toBe("calc(4px + 30px)");
  });

  test("restore puts back original inline values exactly", () => {
    const header = el({ position: "fixed", top: "0px" });
    header.style.setProperty("top", "0px", "");
    const { body, shift } = setup([header]);
    body.style.setProperty("padding-top", "12px", "important");

    shift.apply(28);
    shift.restore();

    expect(body.style.getPropertyValue("padding-top")).toBe("12px");
    expect(body.style.getPropertyPriority("padding-top")).toBe("important");
    expect(header.style.getPropertyValue("top")).toBe("0px");
    expect(header.style.getPropertyPriority("top")).toBe("");
    expect(shift.currentOffset).toBe(0);
  });

  test("restore removes properties that had no inline value", () => {
    const header = el({ position: "fixed", top: "0px" });
    const { body, shift } = setup([header]);
    shift.apply(28);
    shift.restore();
    expect(body.style.getPropertyValue("padding-top")).toBe("");
    expect(header.style.getPropertyValue("top")).toBe("");
  });

  test("apply with a new offset replaces the old one", () => {
    const header = el({ position: "fixed", top: "0px" });
    const { body, shift } = setup([header]);
    shift.apply(28);
    shift.apply(50);
    expect(body.style.getPropertyValue("padding-top")).toBe("50px");
    expect(header.style.getPropertyValue("top")).toBe("50px");
  });

  test("apply(0) leaves the page unchanged", () => {
    const header = el({ position: "fixed", top: "0px" });
    const { body, shift } = setup([header]);
    shift.apply(0);
    expect(body.style.getPropertyValue("padding-top")).toBe("");
    expect(header.style.getPropertyValue("top")).toBe("");
  });

  test("an element that throws is logged and does not stop the shift", () => {
    const bad = el({ position: "fixed", top: "0px" });
    bad.style.setProperty = () => {
      throw new Error("boom");
    };
    const good = el({ position: "fixed", top: "0px" });
    const { body, shift } = setup([bad, good]);
    const warn = console.warn;
    console.warn = () => {};
    try {
      shift.apply(20);
    } finally {
      console.warn = warn;
    }
    expect(body.style.getPropertyValue("padding-top")).toBe("20px");
    expect(good.style.getPropertyValue("top")).toBe("20px");
  });
});
