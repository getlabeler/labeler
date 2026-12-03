/**
 * Page shift for top banners (specs/04-action/banners/top-banner/spec.md §1.2).
 *
 * A top banner in "push-content" mode moves the whole host page down by the banner height:
 *  - the body gets extra top padding, so in-flow content starts below the banner;
 *  - fixed elements and page-level sticky elements that are positioned from the top edge
 *    (`top` >= 0) get the same extra `top` offset, so app headers (and headers stacked below
 *    them) keep their layout below the banner.
 *
 * Every inline value that is changed is saved first and restored exactly on `restore()`.
 * Errors are logged and never thrown into the host page (CLAUDE.md rule 5).
 */

type InlineStyle = Pick<
  CSSStyleDeclaration,
  "getPropertyValue" | "getPropertyPriority" | "setProperty" | "removeProperty"
>;

type StyleTarget = { style: InlineStyle };

type SavedStyle = { element: StyleTarget; property: string; value: string; priority: string };

export type ComputedStyleReader = (
  element: Element
) => Pick<
  CSSStyleDeclaration,
  "position" | "top" | "paddingTop" | "boxSizing" | "overflowX" | "overflowY" | "minHeight"
>;

const SCROLLING_OVERFLOW = new Set(["auto", "scroll", "hidden", "overlay"]);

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
 * True when a host element is positioned from the top edge of the viewport and so must move
 * down with the page: position fixed or sticky with a pixel `top` of 0 or more. Negative
 * values (off-screen drawers, skip links) stay where they are.
 */
export function isTopAnchored(position: string, top: string): boolean {
  if (position !== "fixed" && position !== "sticky") return false;
  const topPx = parsePixels(top);
  return topPx !== undefined && topPx >= 0;
}

export class PageShift {
  private readonly doc: Document;
  private readonly readStyle: ComputedStyleReader;
  private saved: SavedStyle[] = [];
  private shifted = new Set<Element>();
  /** Direct body children whose min-height was reduced (full-height app shells). */
  private shells = new Set<Element>();
  private offset = 0;
  private observer: MutationObserver | null = null;
  private pending = new Set<Element>();
  private removals = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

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
      const computed = this.readStyle(body);
      // A body that fills the viewport exactly (app-shell layouts) must not grow by the
      // padding, or its bottom edge is pushed out of view. Border-box keeps its height.
      const viewportHeight = this.doc.defaultView?.innerHeight;
      const bodyHeight = body.getBoundingClientRect?.().height;
      const fillsViewport =
        viewportHeight !== undefined && bodyHeight !== undefined && Math.abs(bodyHeight - viewportHeight) < 1;
      if (fillsViewport && computed.boxSizing !== "border-box") {
        this.setStyle(body, "box-sizing", "border-box");
      }
      this.setStyle(body, "padding-top", addPixels(computed.paddingTop || "0px", offset));
      this.shrinkViewportShells(body);
      this.shiftAll(this.collect([body]));
      this.observe(body);
    } catch (err) {
      console.warn("[Labeler] Could not shift the page for the top banner:", err);
    }
  }

  /**
   * App shells often put `min-height: 100vh` on a wrapper inside the body. After the shift
   * that wrapper plus the offset is taller than the viewport, so the page gets a scrollbar
   * for the banner height alone. Such direct children of the body get their minimum height
   * reduced by the offset (top-banner spec §1.2).
   */
  private shrinkViewportShells(body: HTMLElement): void {
    const viewportHeight = this.doc.defaultView?.innerHeight;
    if (viewportHeight === undefined || !(this.offset > 0)) return;
    // Only when the offset alone makes the page taller than the viewport. On a long page the
    // scrollbar is there anyway, and the wrapper keeps its height.
    const bodyHeight = body.getBoundingClientRect?.().height;
    if (bodyHeight === undefined || bodyHeight > viewportHeight + this.offset + 1) return;
    for (const child of Array.from(body.children ?? [])) {
      if (this.shells.has(child) || !(child as unknown as StyleTarget).style) continue;
      try {
        const minHeight = parsePixels(this.readStyle(child).minHeight ?? "");
        if (minHeight === undefined || Math.abs(minHeight - viewportHeight) >= 1) continue;
        // 100vh keeps following the viewport when the window is resized.
        this.setStyle(child as unknown as StyleTarget, "min-height", `calc(100vh - ${this.offset}px)`);
        this.shells.add(child);
      } catch (err) {
        console.warn("[Labeler] Could not fit a full-height page wrapper below the top banner:", err);
      }
    }
  }

  /** Puts every changed inline style back to its original value and stops observing. */
  public restore(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.pending.clear();
    this.removals = false;

    for (let i = this.saved.length - 1; i >= 0; i--) this.restoreEntry(this.saved[i]);
    this.saved = [];
    this.shifted.clear();
    this.shells.clear();
    this.offset = 0;
  }

  private restoreEntry({ element, property, value, priority }: SavedStyle): void {
    try {
      if (value === "") element.style.removeProperty(property);
      else element.style.setProperty(property, value, priority);
    } catch (err) {
      console.warn("[Labeler] Could not restore a page style:", err);
    }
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

  /** Restores one shifted element. */
  private unshift(element: Element): void {
    if (!this.shifted.delete(element)) return;
    this.saved = this.saved.filter((entry) => {
      // Only the shifted `top`: a reduced shell min-height stays while the banner is shown.
      if (entry.element !== (element as unknown as StyleTarget) || entry.property !== "top") return true;
      this.restoreEntry(entry);
      return false;
    });
  }

  /**
   * Lists `roots` and all their descendants once each (body itself is skipped). A root can
   * also be a descendant of another root; a duplicate would save its shifted style twice.
   */
  private collect(roots: Element[]): Element[] {
    const out = new Set<Element>();
    for (const root of roots) {
      if (root !== this.doc.body) out.add(root);
      const all = root.getElementsByTagName("*");
      for (let i = 0; i < all.length; i++) out.add(all[i]);
    }
    return [...out];
  }

  /**
   * Shifts the anchored elements in `elements` and un-shifts those that are no longer anchored.
   * All style reads happen before any write, so the browser does not re-layout per element.
   */
  private shiftAll(elements: Element[]): void {
    const toShift: Array<{ element: Element; top: string }> = [];
    const toUnshift: Element[] = [];

    for (const element of elements) {
      if (!(element as unknown as StyleTarget).style) continue;
      try {
        const computed = this.readStyle(element);
        const wasShifted = this.shifted.has(element);
        // The top of a shifted element includes our offset, but the position does not change.
        const anchored = wasShifted
          ? computed.position === "fixed" || computed.position === "sticky"
          : isTopAnchored(computed.position, computed.top);
        const pageLevel = anchored && (computed.position === "fixed" || this.isPageLevelSticky(element));
        if (pageLevel && !wasShifted) toShift.push({ element, top: computed.top });
        else if (!pageLevel && wasShifted) toUnshift.push(element);
      } catch (err) {
        console.warn("[Labeler] Could not check a page element for the top banner:", err);
      }
    }

    for (const element of toUnshift) this.unshift(element);
    for (const { element, top } of toShift) {
      try {
        this.setStyle(element as unknown as StyleTarget, "top", addPixels(top, this.offset));
        this.shifted.add(element);
      } catch (err) {
        console.warn("[Labeler] Could not shift a pinned page element:", err);
      }
    }
  }

  /**
   * A sticky element sticks to its nearest scrolling ancestor. Only sticky elements that stick
   * to the page viewport move with the page; sticky table headers inside a scroll box stay.
   */
  private isPageLevelSticky(element: Element): boolean {
    const root = this.doc.documentElement;
    for (let node = element.parentElement; node && node !== this.doc.body && node !== root; node = node.parentElement) {
      const style = this.readStyle(node);
      if (SCROLLING_OVERFLOW.has(style.overflowY) || SCROLLING_OVERFLOW.has(style.overflowX)) return false;
    }
    return true;
  }

  /** Watches for headers that the page adds later (SPAs) or that a class change pins or unpins. */
  private observe(body: HTMLElement): void {
    const Observer = this.doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
    if (!Observer) return;
    this.observer = new Observer((records) => {
      for (const record of records) {
        if (record.type === "childList") {
          record.addedNodes.forEach((node) => {
            if (node.nodeType === 1) this.pending.add(node as Element);
          });
          if (record.removedNodes.length > 0) this.removals = true;
        } else if (record.type === "attributes" && record.target.nodeType === 1) {
          this.pending.add(record.target as Element);
        }
      }
      if ((this.pending.size > 0 || this.removals) && !this.flushTimer) {
        this.flushTimer = setTimeout(() => this.flush(), 50);
      }
    });
    this.observer.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  private flush(): void {
    this.flushTimer = null;
    const roots = [...this.pending].filter((el) => el.isConnected);
    this.pending.clear();

    if (this.removals) {
      // Restore and forget elements the page removed, so they are not kept alive and a
      // re-inserted element is checked again from its original style.
      this.removals = false;
      for (const element of [...this.shifted]) {
        if (!element.isConnected) this.unshift(element);
      }
    }

    if (roots.length > 0) this.shiftAll(this.collect(roots));

    // An SPA can mount its full-height shell, or switch to one, after the banner is shown.
    const body = this.doc.body;
    if (body && roots.some((el) => el === body || el.parentElement === body)) {
      this.shrinkViewportShells(body);
    }
  }
}
