import { isExtensionContextInvalidated } from "../services/context-invalidation";
import { ACTION_DEFAULTS } from "../schema/values";
import { normalizeTitle, titleValue } from "../engine/context/page-context";

export interface TabActionOptions {
  text: string;
  color?: string;
  mode?: "prefix" | "suffix" | "replace";
  labelName?: string;
}

interface SavedFavicon {
  rel: string;
  href: string;
  type?: string;
  sizes?: string;
}

export function computeSequentialTitle(originalTitle: string, configs: TabActionOptions[]): string {
  let targetTitle = originalTitle;
  for (const config of configs) {
    const mode = config.mode || ACTION_DEFAULTS["browser-tab"].mode;
    const text = config.text || "";

    if (mode === "prefix") {
      targetTitle = text.endsWith(" ") ? `${text}${targetTitle}` : `${text} ${targetTitle}`;
    } else if (mode === "suffix") {
      targetTitle = text.startsWith(" ") ? `${targetTitle}${text}` : `${targetTitle} ${text}`;
    } else {
      // "replace", and any unknown mode from stored JSON.
      targetTitle = text;
    }
  }
  return targetTitle;
}

/** Loop guard (spec §1 rule 2): at most this many observer re-applies in any REAPPLY_WINDOW_MS. */
const MAX_REAPPLIES_PER_WINDOW = 10;
const REAPPLY_WINDOW_MS = 1000;

/**
 * Manages browser tab title and tab favicon/theme color labeling.
 */
export class TabIndicatorManager {
  private originalTitle: string = "";
  private savedOriginalIcons: SavedFavicon[] = [];
  private originalThemeColor: string | null = null;
  private currentAppliedTitle: string | null = null;
  private currentAppliedColor: string | null = null;
  private titleObserver: MutationObserver | null = null;
  private activeConfigs: TabActionOptions[] = [];
  /** Times of the observer re-applies in the last REAPPLY_WINDOW_MS (a sliding window). */
  private reapplyTimes: number[] = [];
  private reapplySuspended = false;
  /** Called when the page's own title changes (title extraction, live values). */
  private pageTitleListener: (() => void) | null = null;
  /** The page title last reported to the listener, so Labeler's own writes report nothing. */
  private lastReportedPageTitle: string | null = null;
  /** The `<title>` element and head that the observer watches now. */
  private observedTitle: Element | null = null;
  private observedHead: Element | null = null;

  constructor() {
    if (typeof document !== "undefined") {
      this.originalTitle = document.title;
      this.initObserver();
    }
  }

  private initObserver(): void {
    if (typeof MutationObserver === "undefined") return;

    // Observe title mutations to preserve custom titles across client-side SPA routing.
    // Labeler's own write is recognized by its text, not by a time window: a time window also
    // hides a page title set right after Labeler's write. Labeler's `document.title` and
    // `<title>` writes happen in one task, so the observer sees both in one callback.
    this.titleObserver = new MutationObserver((records: MutationRecord[] = []) => {
      if (isExtensionContextInvalidated()) {
        this.titleObserver?.disconnect();
        this.titleObserver = null;
        return;
      }
      // A head child or <html> child changed: observe the current <title> and head when they
      // are new elements. Other head changes (styles, scripts, Labeler's favicon) end here.
      const titleRecord = records.length === 0 || records.some((r) => r.target !== this.observedHead && r.target !== document.documentElement);
      const moved = this.observeTitleTargets();
      if (!titleRecord && !moved) return;
      try {
        this.labelPageTitleChange();
      } catch (err) {
        console.warn("[Labeler] Could not label the page title:", err);
      }
      this.reportPageTitleChange();
    });
    this.observeTitleTargets();
  }

  /**
   * Observes the `<title>` element (text changes) and its parents (a `<title>` element or
   * head that the page adds or replaces). Does nothing when the `<title>` element and the head
   * are the ones already observed. A MutationObserver cannot stop one target, so on a change it
   * is disconnected and set up again. This runs only at the start of the callback, after the
   * records were delivered, so no record is lost. Returns true when the targets changed.
   */
  private observeTitleTargets(): boolean {
    const observer = this.titleObserver;
    if (!observer || typeof document === "undefined") return false;
    const titleEl = document.querySelector("title");
    const head = document.head ?? null;
    if (this.observedTitle === titleEl && this.observedHead === head && (titleEl || head)) return false;
    observer.disconnect();
    if (titleEl) observer.observe(titleEl, { childList: true, subtree: true, characterData: true });
    if (head) observer.observe(head, { childList: true });
    if (document.documentElement) observer.observe(document.documentElement, { childList: true });
    this.observedTitle = titleEl;
    this.observedHead = head;
    return true;
  }

  /** Applies the tab label again when the page changed its title (spec 04-action/tab-title rule 2). */
  private labelPageTitleChange(): void {
    if (this.activeConfigs.length === 0 || this.reapplySuspended) return;

    const current = document.title;
    if (!current) return;

    const own = this.ownTitle(current);
    if (own !== null) {
      this.currentAppliedTitle = own;
      return;
    }

    // The page changed its title: use it as the base and apply the label to it again.
    if (!this.allowReapply()) return;
    this.originalTitle = current;
    this.reapply();
  }

  /**
   * The title Labeler wrote when `current` is one: the one it applied, or the one its configs
   * give for the page's title. Null when `current` is the page's own title. Pure.
   */
  private ownTitle(current: string): string | null {
    if (this.activeConfigs.length === 0 || this.currentAppliedTitle === null) return null;
    if (this.isAppliedTitle(current)) return this.currentAppliedTitle;
    const expected = computeSequentialTitle(this.originalTitle, this.activeConfigs);
    return normalizeTitle(current) === normalizeTitle(expected) ? expected : null;
  }

  /** Tells the listener when the page's own title changed. Labeler's own writes report nothing. */
  private reportPageTitleChange(): void {
    if (!this.pageTitleListener) return;
    const title = this.getPageTitle();
    if (title === this.lastReportedPageTitle) return;
    this.lastReportedPageTitle = title;
    try {
      this.pageTitleListener();
    } catch (err) {
      console.warn("[Labeler] Could not handle a page title change:", err);
    }
  }

  /**
   * Sets the function that runs when the page's own title changes (one listener: the live
   * values watcher). Labeler's own title writes do not call it.
   */
  public onPageTitleChange(listener: (() => void) | null): void {
    this.pageTitleListener = listener;
    this.lastReportedPageTitle = listener ? this.getPageTitle() : null;
  }

  /**
   * The page's own title (specs/02-extract/title/spec.md rule 2): never a title that Labeler
   * wrote. Null when the page has no title or an empty one.
   */
  public getPageTitle(): string | null {
    if (typeof document === "undefined") return null;
    const current = document.title;
    // Labeler shows its label: the page's title is the base under it. A <title> element that
    // Labeler created for a page without a title gives an empty base, so null.
    if (this.ownTitle(current) !== null) {
      return titleValue(this.originalTitle);
    }
    return titleValue(current);
  }

  /** True when `title` (as `document.title` returns it) is the title Labeler applied. */
  private isAppliedTitle(title: string): boolean {
    return this.currentAppliedTitle !== null && normalizeTitle(title) === normalizeTitle(this.currentAppliedTitle);
  }

  /**
   * Loop guard: counts observer re-applies in a sliding window. When the page puts its title
   * back more than MAX_REAPPLIES_PER_WINDOW times in any REAPPLY_WINDOW_MS, re-applies stop
   * until the next apply() from an evaluation, so Labeler and the page never rewrite each
   * other forever.
   */
  private allowReapply(): boolean {
    const now = Date.now();
    this.reapplyTimes = this.reapplyTimes.filter((t) => now - t < REAPPLY_WINDOW_MS);
    if (this.reapplyTimes.length < MAX_REAPPLIES_PER_WINDOW) {
      this.reapplyTimes.push(now);
      return true;
    }
    this.reapplySuspended = true;
    console.warn(
      "[Labeler] The page keeps changing its title. The tab title label is paused until the next evaluation."
    );
    return false;
  }

  public apply(configOrConfigs: TabActionOptions | TabActionOptions[]): void {
    this.applyConfigs(configOrConfigs, { fromObserver: false });
  }

  private applyConfigs(
    configOrConfigs: TabActionOptions | TabActionOptions[],
    opts: { fromObserver: boolean }
  ): void {
    const configs = Array.isArray(configOrConfigs) ? configOrConfigs : [configOrConfigs];
    // An evaluation (not the observer) ends a loop-guard pause and starts a new count.
    if (!opts.fromObserver) this.resetLoopGuard();
    // Same tab actions and our title still shows: write nothing (live-values spec §1.7).
    if (
      configs.length > 0 &&
      this.currentAppliedTitle !== null &&
      // Browsers strip and collapse whitespace in document.title, so compare the normalized form.
      normalizeTitle(document.title) === normalizeTitle(this.currentAppliedTitle) &&
      JSON.stringify(configs) === JSON.stringify(this.activeConfigs)
    ) {
      return;
    }
    this.activeConfigs = configs;
    if (configs.length === 0) {
      this.clear();
      return;
    }

    // A title other than the one Labeler applied is the page's own title (for example set by
    // SPA routing, possibly while the observer ignored mutations). Use it as the base, also
    // when it is empty: an older base would bring back a title that the page removed.
    if (this.currentAppliedTitle === null || !this.isAppliedTitle(document.title)) {
      this.originalTitle = document.title;
    }

    // 1. Format document.title sequentially across configured tab actions
    const targetTitle = computeSequentialTitle(this.originalTitle, configs);
    let appliedColor: string | undefined;

    for (const config of configs) {
      if (config.color) {
        appliedColor = config.color;
      }
    }

    this.currentAppliedTitle = targetTitle;
    this.writeTitle(targetTitle, { createTag: true });

    // 2. Color tab (Favicon + Theme-Color meta) using the configured color
    if (appliedColor) {
      this.applyColor(appliedColor);
    }
  }

  /**
   * Writes `document.title` and the `<title>` tag in one task. The title observer recognizes
   * the result as Labeler's own title by its text (see initObserver).
   */
  private writeTitle(title: string, opts: { createTag?: boolean } = {}): void {
    document.title = title;
    let titleTag = document.querySelector("title");
    if (!titleTag && opts.createTag) {
      titleTag = document.createElement("title");
      document.head?.appendChild(titleTag);
    }
    if (titleTag) titleTag.textContent = title;
  }

  private reapply(): void {
    if (this.activeConfigs.length > 0) {
      this.applyConfigs(this.activeConfigs, { fromObserver: true });
    }
  }

  public applyColor(color: string): void {
    this.currentAppliedColor = color;
    if (typeof document === "undefined" || !document.head) return;

    // A. Temporarily remove existing favicons so Chrome is forced to use our colored icon
    const existingIcons = Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        "link[rel*='icon']:not([data-labeler-colored-favicon='true'])"
      )
    );

    if (this.savedOriginalIcons.length === 0 && existingIcons.length > 0) {
      this.savedOriginalIcons = existingIcons.map((link) => ({
        rel: link.rel,
        href: link.href,
        type: link.type,
        sizes: link.sizes?.value,
      }));
    }

    existingIcons.forEach((link) => link.remove());

    const dataUrl = this.createColoredFaviconDataUrl(color);

    let faviconLink = document.querySelector<HTMLLinkElement>(
      "link[data-labeler-colored-favicon='true']"
    );
    if (!faviconLink) {
      faviconLink = document.createElement("link");
      faviconLink.rel = "shortcut icon";
      faviconLink.setAttribute("data-labeler-colored-favicon", "true");
      faviconLink.setAttribute("data-testid", "tab-favicon");
      document.head.insertBefore(faviconLink, document.head.firstChild);
    }
    faviconLink.href = dataUrl;
    faviconLink.setAttribute("data-tab-color", color);

    // B. Inject / update theme-color meta tag
    let metaTheme = document.querySelector<HTMLMetaElement>("meta[name='theme-color']");
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.name = "theme-color";
      metaTheme.setAttribute("data-labeler-theme-color", "true");
      document.head.appendChild(metaTheme);
    } else if (!metaTheme.hasAttribute("data-labeler-theme-color")) {
      // The page's own tag: save its color and mark it, so clear() can find and restore it.
      this.originalThemeColor = metaTheme.content;
      metaTheme.setAttribute("data-labeler-theme-color", "true");
    }
    metaTheme.content = color;
  }

  private createColoredFaviconDataUrl(color: string): string {
    if (typeof document === "undefined") return "";
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return "";

      ctx.beginPath();
      ctx.arc(32, 32, 28, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();

      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.stroke();

      return canvas.toDataURL("image/png");
    } catch {
      return "";
    }
  }

  private resetLoopGuard(): void {
    this.reapplySuspended = false;
    this.reapplyTimes = [];
  }

  public clear(): void {
    this.activeConfigs = [];
    this.resetLoopGuard();
    if (typeof document === "undefined") return;

    // Restore title. When the page changed the title after Labeler applied it (SPA routing),
    // keep the page's title instead of restoring an older one.
    if (this.currentAppliedTitle !== null && !this.isAppliedTitle(document.title)) {
      this.originalTitle = document.title;
    }
    if (this.currentAppliedTitle !== null) {
      this.writeTitle(this.originalTitle);
    }
    this.currentAppliedTitle = null;

    // Restore original favicons
    const customFavicon = document.querySelector<HTMLLinkElement>(
      "link[data-labeler-colored-favicon='true']"
    );
    if (customFavicon) {
      customFavicon.remove();
    }

    if (this.savedOriginalIcons.length > 0) {
      for (const saved of this.savedOriginalIcons) {
        const link = document.createElement("link");
        link.rel = saved.rel;
        link.href = saved.href;
        if (saved.type) link.type = saved.type;
        if (saved.sizes) link.sizes = saved.sizes;
        document.head?.appendChild(link);
      }
      this.savedOriginalIcons = [];
    }

    // Restore theme-color
    const themeMeta = document.querySelector<HTMLMetaElement>("meta[data-labeler-theme-color='true']");
    if (themeMeta) {
      if (this.originalThemeColor !== null) {
        themeMeta.content = this.originalThemeColor;
        themeMeta.removeAttribute("data-labeler-theme-color");
      } else {
        themeMeta.remove();
      }
      this.originalThemeColor = null;
    }

    this.currentAppliedColor = null;
  }

  /**
   * Disconnects the title observer and restores the untouched page title, favicons, and
   * theme-color tag. Used when an orphaned content script tears down on extension reload.
   */
  public destroy(): void {
    this.titleObserver?.disconnect();
    this.titleObserver = null;
    this.clear();
  }

  public getCurrentAppliedTitle(): string | null {
    return this.currentAppliedTitle;
  }

  public getCurrentAppliedColor(): string | null {
    return this.currentAppliedColor;
  }

  public getOriginalTitle(): string {
    return this.originalTitle;
  }
}

let tabIndicatorManagerInstance: TabIndicatorManager | null = null;

/**
 * Returns the tab manager singleton, created on first use. Lazy creation keeps a repeated run of
 * the content bundle from capturing an already-labeled title or adding another title observer.
 */
export function getTabIndicatorManager(): TabIndicatorManager {
  if (!tabIndicatorManagerInstance) {
    tabIndicatorManagerInstance = new TabIndicatorManager();
  }
  return tabIndicatorManagerInstance;
}
