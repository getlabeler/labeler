export interface TabActionOptions {
  text: string;
  color?: string;
  mode?: "prefix" | "suffix" | "replace";
  labelName?: string;
}

/**
 * Manages browser tab title and tab favicon/theme color labeling.
 */
export class TabIndicatorManager {
  private originalTitle: string = "";
  private originalFaviconHref: string | null = null;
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

    // Observe title tag mutations to protect against client-side SPA routing overwrites
    this.titleObserver = new MutationObserver(() => {
      if (this.isUpdating || !this.activeConfig) return;

      if (document.title !== this.currentAppliedTitle) {
        // Host application updated document.title
        this.originalTitle = document.title;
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
      this.currentAppliedTitle = targetTitle;
    } finally {
      this.isUpdating = false;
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

    // A. Inject / update colored favicon
    let faviconLink = document.querySelector<HTMLLinkElement>("link[data-labeler-colored-favicon='true']");
    const existingFavicon = document.querySelector<HTMLLinkElement>(
      "link[rel*='icon']:not([data-labeler-colored-favicon='true'])"
    );

    if (existingFavicon && this.originalFaviconHref === null) {
      this.originalFaviconHref = existingFavicon.href;
    }

    const dataUrl = this.createColoredFaviconDataUrl(color);

    if (!faviconLink) {
      faviconLink = document.createElement("link");
      faviconLink.rel = "icon";
      faviconLink.setAttribute("data-labeler-colored-favicon", "true");
      faviconLink.setAttribute("data-testid", "tab-favicon");
      document.head.appendChild(faviconLink);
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
      } finally {
        this.isUpdating = false;
        this.currentAppliedTitle = null;
      }
    }

    // Restore favicon
    const customFavicon = document.querySelector<HTMLLinkElement>("link[data-labeler-colored-favicon='true']");
    if (customFavicon) {
      customFavicon.remove();
    }
    if (this.originalFaviconHref) {
      const orig = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
      if (orig) {
        orig.href = this.originalFaviconHref;
      }
      this.originalFaviconHref = null;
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
