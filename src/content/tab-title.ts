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
  private activeConfig: TabActionOptions | null = null;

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
      if (this.isUpdating || !this.activeConfig) return;

      const current = document.title;
      if (current && current !== this.currentAppliedTitle) {
        // Only update originalTitle if it is not already our customized text
        if (!this.currentAppliedTitle || !current.includes(this.currentAppliedTitle)) {
          this.originalTitle = current;
        }
        this.reapply();
      }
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

  public apply(config: TabActionOptions): void {
    this.activeConfig = config;
    if (!this.originalTitle && document.title) {
      this.originalTitle = document.title;
    }

    // 1. Format document.title
    const mode = config.mode || "replace";
    const text = config.text || "";
    let targetTitle = "";

    if (mode === "replace") {
      targetTitle = text;
    } else if (mode === "prefix") {
      targetTitle = text.endsWith(" ") ? `${text}${this.originalTitle}` : `${text} ${this.originalTitle}`;
    } else if (mode === "suffix") {
      targetTitle = text.startsWith(" ") ? `${this.originalTitle}${text}` : `${this.originalTitle} ${text}`;
    } else {
      targetTitle = text;
    }

    this.isUpdating = true;
    try {
      document.title = targetTitle;
      let titleTag = document.querySelector("title");
      if (!titleTag) {
        titleTag = document.createElement("title");
        document.head?.appendChild(titleTag);
      }
      titleTag.textContent = targetTitle;
      this.currentAppliedTitle = targetTitle;
    } finally {
      // Keep isUpdating true across microtask boundary so MutationObserver ignores our update
      setTimeout(() => {
        this.isUpdating = false;
      }, 100);
    }

    // 2. Color tab (Favicon + Theme-Color meta)
    if (config.color) {
      this.applyColor(config.color);
    }
  }

  private reapply(): void {
    if (this.activeConfig) {
      this.apply(this.activeConfig);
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
    } else if (!metaTheme.hasAttribute("data-labeler-theme-color") && this.originalThemeColor === null) {
      this.originalThemeColor = metaTheme.content;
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
    this.activeConfig = null;

    // Restore title
    if (this.currentAppliedTitle !== null && this.originalTitle) {
      this.isUpdating = true;
      try {
        document.title = this.originalTitle;
        const titleTag = document.querySelector("title");
        if (titleTag) {
          titleTag.textContent = this.originalTitle;
        }
      } finally {
        setTimeout(() => {
          this.isUpdating = false;
        }, 50);
        this.currentAppliedTitle = null;
      }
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

export const tabIndicatorManager = new TabIndicatorManager();
