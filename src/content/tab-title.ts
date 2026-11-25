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

/** The title as `document.title` returns it: outer whitespace removed, inner runs collapsed. */
function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim();
}

export function computeSequentialTitle(originalTitle: string, configs: TabActionOptions[]): string {
  let targetTitle = originalTitle;
  for (const config of configs) {
    const mode = config.mode || "replace";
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
  private isUpdating: boolean = false;
  private activeConfigs: TabActionOptions[] = [];

  constructor() {
    if (typeof document !== "undefined") {
      this.originalTitle = document.title;
      this.initObserver();
    }
  }

  private initObserver(): void {
    if (typeof MutationObserver === "undefined") return;

    // Observe title mutations to preserve custom titles across client-side SPA routing
    this.titleObserver = new MutationObserver(() => {
      if (this.isUpdating || this.activeConfigs.length === 0) return;

      const current = document.title;
      if (!current) return;

      // Check if current title matches what we already applied or sequential title from our original
      let isOurTitle = this.currentAppliedTitle !== null && current === this.currentAppliedTitle;
      if (!isOurTitle && this.activeConfigs.length > 0 && this.originalTitle) {
        const expected = computeSequentialTitle(this.originalTitle, this.activeConfigs);
        if (current === expected) {
          isOurTitle = true;
          this.currentAppliedTitle = expected;
        }
      }

      if (isOurTitle) return;

      // Only update originalTitle when page genuinely navigates/mutates to a new title
      this.originalTitle = current;
      this.reapply();
    });

    const targetEl = document.querySelector("title") || document.head || document.documentElement;
    if (targetEl) {
      this.titleObserver.observe(targetEl, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
  }

  public apply(configOrConfigs: TabActionOptions | TabActionOptions[]): void {
    const configs = Array.isArray(configOrConfigs) ? configOrConfigs : [configOrConfigs];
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
    // SPA routing, possibly while the observer ignored mutations). Use it as the base.
    if (document.title && document.title !== this.currentAppliedTitle) {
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
   * Writes `document.title` and the `<title>` tag. The title observer ignores mutations
   * until 100 ms after the write, so it does not take Labeler's own title for the page's.
   */
  private writeTitle(title: string, opts: { createTag?: boolean; onSettled?: () => void } = {}): void {
    this.isUpdating = true;
    try {
      document.title = title;
      let titleTag = document.querySelector("title");
      if (!titleTag && opts.createTag) {
        titleTag = document.createElement("title");
        document.head?.appendChild(titleTag);
      }
      if (titleTag) titleTag.textContent = title;
    } finally {
      // Keep isUpdating true across the microtask boundary so the MutationObserver ignores the write.
      setTimeout(() => {
        this.isUpdating = false;
        opts.onSettled?.();
      }, 100);
    }
  }

  private reapply(): void {
    if (this.activeConfigs.length > 0) {
      this.apply(this.activeConfigs);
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

  public clear(): void {
    this.activeConfigs = [];
    if (typeof document === "undefined") return;

    // Restore title. When the page changed the title after Labeler applied it (SPA routing),
    // keep the page's title instead of restoring an older one.
    if (this.currentAppliedTitle !== null && document.title && document.title !== this.currentAppliedTitle) {
      this.originalTitle = document.title;
    }
    if (this.currentAppliedTitle !== null && this.originalTitle) {
      this.writeTitle(this.originalTitle, {
        onSettled: () => {
          this.currentAppliedTitle = null;
        },
      });
    }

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
