import { describe, expect, test } from "bun:test";
import { PageShift, addPixels, isTopAnchored, parsePixels } from "./page-shift";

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

type Computed = {
  position: string;
  top: string;
  paddingTop: string;
  boxSizing: string;
  overflowX: string;
  overflowY: string;
  minHeight: string;
};

type FakeEl = {
  style: FakeStyle;
  computed: Computed;
  children: FakeEl[];
  parentElement: FakeEl | null;
  getElementsByTagName: (tag: string) => FakeEl[];
  getBoundingClientRect: () => { height: number };
  height: number;
  isConnected: boolean;
};

function el(computed: Partial<Computed> = {}, children: FakeEl[] = []): FakeEl {
  const node: FakeEl = {
    style: new FakeStyle(),
    computed: {
      position: "static",
      top: "auto",
      paddingTop: "0px",
      boxSizing: "content-box",
      overflowX: "visible",
      overflowY: "visible",
      minHeight: "0px",
      ...computed,
    },
    children,
    parentElement: null,
    height: 2000,
    isConnected: true,
    getBoundingClientRect: () => ({ height: node.height }),
    getElementsByTagName: () => {
      const out: FakeEl[] = [];
      const walk = (n: FakeEl) => n.children.forEach((c) => (out.push(c), walk(c)));
      walk(node);
      return out;
    },
  };
  children.forEach((c) => (c.parentElement = node));
  return node;
}

function setup(children: FakeEl[], bodyComputed: Partial<Computed> = {}, bodyHeight = 2000) {
  const body = el(bodyComputed, children);
  body.height = bodyHeight;
  const root = el({}, []);
  body.parentElement = root;
  const doc = { body, documentElement: root, defaultView: { innerHeight: 800 } } as unknown as Document;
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

  test("isTopAnchored matches fixed and sticky elements positioned from the top", () => {
    expect(isTopAnchored("fixed", "0px")).toBe(true);
    expect(isTopAnchored("sticky", "10px")).toBe(true);
    expect(isTopAnchored("fixed", "100px")).toBe(true);
    expect(isTopAnchored("fixed", "-50px")).toBe(false);
    expect(isTopAnchored("fixed", "auto")).toBe(false);
    expect(isTopAnchored("absolute", "0px")).toBe(false);
    expect(isTopAnchored("static", "0px")).toBe(false);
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
  test("stacked headers keep their layout: both move by the offset", () => {
    const first = el({ position: "fixed", top: "0px" });
    const second = el({ position: "fixed", top: "50px" });
    const { shift } = setup([first, second]);
    shift.apply(28);
    expect(first.style.getPropertyValue("top")).toBe("28px");
    expect(second.style.getPropertyValue("top")).toBe("calc(50px + 28px)");
  });

  test("off-screen elements with a negative top stay where they are", () => {
    const drawer = el({ position: "fixed", top: "-50px" });
    const { shift } = setup([drawer]);
    shift.apply(28);
    expect(drawer.style.getPropertyValue("top")).toBe("");
  });

  test("sticky elements inside a scroll box are not shifted", () => {
    const th = el({ position: "sticky", top: "0px" });
    const scroller = el({ overflowY: "auto" }, [el({}, [th])]);
    const { shift } = setup([scroller]);
    shift.apply(28);
    expect(th.style.getPropertyValue("top")).toBe("");
  });

  test("a body that fills the viewport gets border-box so it does not grow", () => {
    const { body, shift } = setup([], {}, 800);
    shift.apply(28);
    expect(body.style.getPropertyValue("box-sizing")).toBe("border-box");
    shift.restore();
    expect(body.style.getPropertyValue("box-sizing")).toBe("");
  });

  test("a full-height wrapper in a full-height body is reduced by the offset, then restored", () => {
    const shell = el({ minHeight: "800px" });
    shell.style.setProperty("min-height", "50vh", "");
    const other = el({ minHeight: "0px" });
    const { shift } = setup([shell, other], {}, 800);
    shift.apply(28);
    expect(shell.style.getPropertyValue("min-height")).toBe("calc(100vh - 28px)");
    expect(other.style.getPropertyValue("min-height")).toBe("");
    shift.apply(40);
    expect(shell.style.getPropertyValue("min-height")).toBe("calc(100vh - 40px)");
    shift.restore();
    expect(shell.style.getPropertyValue("min-height")).toBe("50vh");
    expect(shell.style.getPropertyPriority("min-height")).toBe("");
  });

  test("a full-height wrapper is left alone when the body is taller than the viewport", () => {
    const shell = el({ minHeight: "800px" });
    const { shift } = setup([shell]);
    shift.apply(28);
    expect(shell.style.getPropertyValue("min-height")).toBe("");
  });

  test("a normal tall body keeps its box-sizing", () => {
    const { body, shift } = setup([]);
    shift.apply(28);
    expect(body.style.getPropertyValue("box-sizing")).toBe("");
  });
});
