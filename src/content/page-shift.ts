/**
 * Page shift for top banners (specs/04-action/banners/top-banner/spec.md §1.2).
 *
 * A top banner in "push-content" mode moves the whole host page down by the banner height:
 *  - the body gets extra top padding, so in-flow content starts below the banner;
 *  - fixed and sticky elements pinned near the top edge get the same extra `top` offset,
 *    so app headers stay visible below the banner.
 *
 * Every inline value that is changed is saved first and restored exactly on `restore()`.
 * Errors are logged and never thrown into the host page (CLAUDE.md rule 5).
 */

type StyleTarget = {
  style: Pick<CSSStyleDeclaration, "getPropertyValue" | "getPropertyPriority" | "setProperty" | "removeProperty">;
};

type SavedStyle = { element: StyleTarget; property: string; value: string; priority: string };

type ComputedStyleReader = (element: Element) => Pick<CSSStyleDeclaration, "position" | "top" | "paddingTop">;

/** Returns a CSS length that adds `offset` pixels to `original`. */
export function addPixels(original: string, offset: number): string {
  const value = original.trim();
  if (value === "" || value === "0" || value === "0px") return `${offset}px`;
  return `calc(${value} + ${offset}px)`;
}

/** Parses a computed pixel length such as "12px". Returns undefined for "auto" or other units. */
export function parsePixels(value: string): number | undefined {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value.trim());
  return match ? Number(match[1]) : undefined;
}

/**
 * True when a host element is pinned near the top edge of the viewport, so a top banner of
 * height `offset` would cover it: position fixed or sticky with a pixel `top` below `offset`.
 */
export function isPinnedUnderBanner(position: string, top: string, offset: number): boolean {
  if (position !== "fixed" && position !== "sticky") return false;
  const topPx = parsePixels(top);
  return topPx !== undefined && topPx < offset;
}

export class PageShift {
  private saved: SavedStyle[] = [];
  private shifted = new Set<StyleTarget>();
  private offset = 0;
  private observer: MutationObserver | null = null;
  private pending = new Set<Element>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly doc: Document;
  private readonly readStyle: ComputedStyleReader;

  constructor(doc?: Document, readStyle?: ComputedStyleReader) {
    this.doc = doc ?? document;
    this.readStyle = readStyle ?? ((el) => getComputedStyle(el));
  }

  /** The offset (px) applied now. 0 means the page is not shifted. */
  public get currentOffset(): number {
    return this.offset;
  }

  /**
   * Shifts the page down by `offset` pixels. A previous shift is restored first, so calling
   * this again with a new height replaces the old offset. An offset of 0 or less restores.
   */
  public apply(offset: number): void {
    if (offset === this.offset) return;
    this.restore();
    if (!(offset > 0)) return;

    const body = this.doc.body;
    if (!body) return;

    try {
      this.offset = offset;
      const bodyPadding = this.readStyle(body).paddingTop || "0px";
      this.setStyle(body, "padding-top", addPixels(bodyPadding, offset));
      this.scan(body);
      this.observe(body);
    } catch (err) {
      console.warn("[Labeler] Could not shift the page for the top banner:", err);
    }
  }

  /** Puts every changed inline style back to its original value and stops observing. */
  public restore(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.pending.clear();

    for (let i = this.saved.length - 1; i >= 0; i--) {
      const { element, property, value, priority } = this.saved[i];
      try {
        if (value === "") element.style.removeProperty(property);
        else element.style.setProperty(property, value, priority);
      } catch (err) {
        console.warn("[Labeler] Could not restore a page style:", err);
      }
    }
    this.saved = [];
    this.shifted.clear();
    this.offset = 0;
  }

  private setStyle(element: StyleTarget, property: string, value: string): void {
    this.saved.push({
      element,
      property,
      value: element.style.getPropertyValue(property),
      priority: element.style.getPropertyPriority(property),
    });
    element.style.setProperty(property, value, "important");
  }

  /** Restores one shifted element so it can be checked again. */
  private restoreElement(target: StyleTarget): void {
    if (!this.shifted.has(target)) return;
    this.shifted.delete(target);
    this.saved = this.saved.filter((entry) => {
      if (entry.element !== target) return true;
      try {
        if (entry.value === "") target.style.removeProperty(entry.property);
        else target.style.setProperty(entry.property, entry.value, entry.priority);
      } catch (err) {
        console.warn("[Labeler] Could not restore a page style:", err);
      }
      return false;
    });
  }

  /** Shifts `root` and its descendants if they are pinned under the banner. */
  private scan(root: Element): void {
    this.shiftIfPinned(root);
    const all = root.getElementsByTagName("*");
    for (let i = 0; i < all.length; i++) {
      this.shiftIfPinned(all[i]);
    }
  }

  private shiftIfPinned(element: Element): void {
    const target = element as unknown as StyleTarget;
    if (element === this.doc.body || this.shifted.has(target) || !target.style) return;
    try {
      const computed = this.readStyle(element);
      if (!isPinnedUnderBanner(computed.position, computed.top, this.offset)) return;
      this.shifted.add(target);
      this.setStyle(target, "top", addPixels(computed.top, this.offset));
    } catch (err) {
      console.warn("[Labeler] Could not shift a pinned page element:", err);
    }
  }

  /** Watches for headers that the page adds later (SPAs) or that become fixed by a class change. */
  private observe(body: HTMLElement): void {
    const Observer = this.doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
    if (!Observer) return;
    this.observer = new Observer((records) => {
      for (const record of records) {
        if (record.type === "childList") {
          record.addedNodes.forEach((node) => {
            if (node.nodeType === 1) this.pending.add(node as Element);
          });
        } else if (record.type === "attributes" && record.target.nodeType === 1) {
          // A class change can pin or unpin an element. Undo an earlier shift and check again.
          this.restoreElement(record.target as unknown as StyleTarget);
          this.pending.add(record.target as Element);
        }
      }
      if (this.pending.size > 0 && !this.flushTimer) {
        this.flushTimer = setTimeout(() => this.flush(), 50);
      }
    });
    this.observer.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  private flush(): void {
    this.flushTimer = null;
    const elements = [...this.pending];
    this.pending.clear();
    for (const element of elements) {
      if (element.isConnected) this.scan(element);
    }
  }
}
