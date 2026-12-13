import overlayStyles from "./overlay.css?inline";
import { ACTION_DEFAULTS } from "../schema/values";
import type { BadgeCorner, ResolvedBanner } from "../engine/actions/resolved-indicator";
import { PageShift } from "./page-shift";
import { computeDiagonalLayout } from "../engine/actions/diagonal-geometry";

const CONTAINER_ID = "__labeler_indicator_host__";

export interface RenderOptions {
  /**
   * A live value changed (specs/02-extract/live-values/spec.md §1.7): pulse and flash must not
   * start again. Defaults to false, so a page load or a navigation plays them as before.
   */
  live?: boolean;
}

/** The output of one render, used to skip a render that would draw the same thing. */
const renderKey = (banners: ResolvedBanner[]) => JSON.stringify(banners);
/** The same output with the text left out: equal keys mean only the text changed. */
const layoutKey = (banners: ResolvedBanner[]) =>
  JSON.stringify(banners.map((b) => ({ ...b, text: undefined, banner: { ...b.banner, content: undefined } })));

/**
 * Manages the singleton Shadow DOM host and rendering of visual indicators.
 */
export class IndicatorRenderer {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private cleanups: Array<() => void> = [];
  private pageShift = new PageShift();
  private lastKey: string | null = null;
  private lastLayoutKey: string | null = null;
  /** When the current pulse animation started, so a live redraw can continue it. */
  private pulseStartedAt = 0;
  /** True while a drawn page border pulses. */
  private pulseRunning = false;

  constructor() {
    this.ensureHost();
  }

  private ensureHost(): ShadowRoot {
    if (this.shadow && this.host && document.contains(this.host)) {
      return this.shadow;
    }

    const existing = document.getElementById(CONTAINER_ID);
    if (existing) {
      existing.remove();
    }

    this.host = document.createElement("div");
    this.host.id = CONTAINER_ID;
    this.host.setAttribute("data-testid", "labeler-indicator-root");
    this.host.style.position = "fixed";
    this.host.style.top = "0";
    this.host.style.left = "0";
    this.host.style.width = "100%";
    this.host.style.height = "100%";
    this.host.style.pointerEvents = "none";
    this.host.style.zIndex = "2147483647";

    this.shadow = this.host.attachShadow({ mode: "open" });

    // Inject isolated CSS inside the Shadow Root
    const styleEl = document.createElement("style");
    styleEl.textContent = overlayStyles;
    this.shadow.appendChild(styleEl);

    document.documentElement.appendChild(this.host);
    return this.shadow;
  }

  /**
   * Clears any currently rendered indicators.
   */
  public clear(): void {
    for (const cleanup of this.cleanups) {
      try {
        cleanup();
      } catch {
        // Keep running remaining cleanups (e.g. PageShift.restore) if one throws.
      }
    }
    this.cleanups = [];
    this.lastKey = null;
    this.lastLayoutKey = null;
    this.pulseRunning = false;

    if (!this.shadow) return;
    const container = this.shadow.querySelector(".labeler-container");
    if (container) {
      container.remove();
    }
  }

  /**
   * Restores page shifts, cleans up observers/listeners, and removes the Shadow DOM host.
   * Used when an orphaned content script tears down after an extension update or reload.
   */
  public destroy(): void {
    this.clear();
    try {
      this.pageShift.restore();
    } catch {
      // Never leak teardown errors onto the host page.
    }
    this.host?.remove();
    this.host = null;
    this.shadow = null;
  }

  /**
   * Renders the resolved active banners.
   */
  public render(resolvedBanners: ResolvedBanner[], options: RenderOptions = {}): void {
    const key = renderKey(resolvedBanners);
    const container = this.currentContainer();
    // Same output as on screen: draw nothing (live-values spec §1.7).
    if (key === this.lastKey && (resolvedBanners.length === 0 || container)) return;

    // A live change of text only: update the text in place, so no animation starts again.
    if (options.live && container && this.lastLayoutKey === layoutKey(resolvedBanners)) {
      const elements = Array.from(container.children) as HTMLElement[];
      resolvedBanners.forEach((item, i) => {
        const el = elements[i];
        if (!el || item.banner.type === "page_border") return;
        const textEl = el.querySelector<HTMLElement>(".labeler-diagonal-text") ?? el;
        textEl.textContent = item.text || item.labelName;
      });
      this.lastKey = key;
      return;
    }

    this.drawAll(resolvedBanners, options);
    this.lastKey = key;
    this.lastLayoutKey = layoutKey(resolvedBanners);
  }

  /** The rendered container, or null when nothing is drawn or the page removed the host. */
  private currentContainer(): HTMLElement | null {
    if (!this.shadow || !this.host || !document.contains(this.host)) return null;
    return this.shadow.querySelector<HTMLElement>(".labeler-container");
  }

  private drawAll(resolvedBanners: ResolvedBanner[], options: RenderOptions): void {
    const shadow = this.ensureHost();
    this.clear();

    const live = Boolean(options.live);
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    // A pulse that first appears on a live change starts now, not at an old time.
    if (!live || !this.pulseRunning) this.pulseStartedAt = now;
    this.pulseRunning = resolvedBanners.some((b) => b.banner.type === "page_border" && b.banner.pulse);

    if (resolvedBanners.length === 0) return;

    const container = document.createElement("div");
    container.className = "labeler-container";

    for (const item of resolvedBanners) {
      const { banner, text, labelName } = item;
      const el = document.createElement("div");
      el.textContent = text || labelName;
      el.style.backgroundColor = banner.color;
      el.style.opacity = String(banner.opacity);
      el.style.color = banner.textColor || ACTION_DEFAULTS.banner.textColor;
      if (banner.textSize) el.style.fontSize = banner.textSize;
      if (banner.textFont) el.style.fontFamily = banner.textFont;
      if (banner.height && banner.type !== "diagonal_banner") {
        el.style.height = banner.height.endsWith("px") ? banner.height : `${banner.height}px`;
        el.style.boxSizing = "border-box";
      }

      switch (banner.type) {
        case "top_banner":
          el.className = "labeler-banner-top";
          el.setAttribute("data-testid", "indicator-banner-top");
          el.setAttribute("data-labeler-banner", "top");
          el.setAttribute("data-position-mode", banner.positionMode ?? ACTION_DEFAULTS.banner.positionMode);
          break;
        case "bottom_banner":
          el.className = "labeler-banner-bottom";
          el.setAttribute("data-testid", "indicator-banner-bottom");
          el.setAttribute("data-labeler-banner", "bottom");
          break;
        case "corner_banner":
          el.className = "labeler-corner-badge";
          el.setAttribute("data-testid", "indicator-corner-badge");
          el.setAttribute("data-corner", banner.corner || ACTION_DEFAULTS["corner-badge"].corner);
          break;
        case "diagonal_banner": {
          // Overlay only (diagonal-banner spec §1.5): the shape is set by layoutDiagonalBanners.
          const diagonalDefaults = ACTION_DEFAULTS["diagonal-banner"];
          el.className = "labeler-diagonal-banner";
          el.setAttribute("data-testid", "indicator-diagonal-banner");
          el.setAttribute("data-corner", banner.corner || diagonalDefaults.corner);
          el.setAttribute("data-angle", String(banner.angle ?? diagonalDefaults.angle));
          el.setAttribute("data-distance", String(banner.distanceFromCorner ?? diagonalDefaults.distanceFromCorner));
          el.setAttribute(
            "data-thickness",
            String(parseFloat(banner.height || String(diagonalDefaults.height)) || diagonalDefaults.height)
          );
          el.textContent = "";
          const textEl = document.createElement("span");
          textEl.className = "labeler-diagonal-text";
          textEl.textContent = text || labelName;
          el.appendChild(textEl);
          break;
        }
        case "page_border": {
          const borderColor = banner.color || ACTION_DEFAULTS["page-border"].color;
          el.className = "labeler-page-border";
          el.style.backgroundColor = "transparent";
          el.style.borderColor = borderColor;
          el.style.borderStyle = banner.borderStyle || ACTION_DEFAULTS["page-border"].style;
          if (banner.bannerSize) {
            el.style.borderWidth = banner.bannerSize.endsWith("px")
              ? banner.bannerSize
              : `${banner.bannerSize}px`;
          }
          el.textContent = ""; // borders don't display text
          el.setAttribute("data-testid", "indicator-border");

          el.style.setProperty("--labeler-base-opacity", String(banner.opacity));
          el.style.setProperty("--labeler-border-color", borderColor);
          el.style.setProperty(
            "--labeler-pulse-duration",
            `${banner.pulseDuration || ACTION_DEFAULTS["page-border"].pulseDuration}s`
          );

          if (banner.pulse) {
            el.classList.add("is-pulsing");
            // On a live redraw, continue the running pulse instead of starting it again.
            if (live) el.style.animationDelay = `-${((now - this.pulseStartedAt) / 1000).toFixed(3)}s`;
          }

          if (banner.flash) {
            let flashTimeout: ReturnType<typeof setTimeout> | null = null;

            const removeFlash = () => {
              if (flashTimeout) {
                clearTimeout(flashTimeout);
                flashTimeout = null;
              }
              if (el.classList.contains("is-flashing")) {
                el.classList.remove("is-flashing");
                // Once flash ends upfront, pulse takes over smoothly
                if (banner.pulse) {
                  void el.offsetWidth;
                  el.classList.add("is-pulsing");
                }
              }
            };

            const onAnimationEnd = (e: AnimationEvent) => {
              if (e.animationName.includes("flash")) {
                removeFlash();
              }
            };
            el.addEventListener("animationend", onAnimationEnd);

            const triggerFlash = () => {
              if (document.visibilityState === "visible") {
                removeFlash();
                void el.offsetWidth;
                el.classList.add("is-flashing");

                flashTimeout = setTimeout(() => {
                  removeFlash();
                }, 800);
              }
            };

            document.addEventListener("visibilitychange", triggerFlash);
            window.addEventListener("focus", triggerFlash);

            this.cleanups.push(() => {
              removeFlash();
              el.removeEventListener("animationend", onAnimationEnd);
              document.removeEventListener("visibilitychange", triggerFlash);
              window.removeEventListener("focus", triggerFlash);
            });

            // Flash on load and navigation only; a live value change never flashes again.
            if (!live && document.visibilityState === "visible") {
              triggerFlash();
            }
          }
          break;
        }
        case "browser_tab":
          // Tab title updates handled separately
          break;
      }

      container.appendChild(el);
    }

    shadow.appendChild(container);
    this.layoutTopBanners(container);
    this.layoutDiagonalBanners(container);
  }

  /**
   * Clips each diagonal banner to its strip and places its text (diagonal-banner spec §1.3,
   * §1.4). Each banner fills the viewport and is anchored to the real viewport corner, so a
   * page shift never moves it. The shape follows viewport size changes.
   */
  private layoutDiagonalBanners(container: HTMLElement): void {
    const banners = Array.from(container.querySelectorAll<HTMLElement>(".labeler-diagonal-banner"));
    if (banners.length === 0) return;

    const update = () => {
      for (const el of banners) {
        try {
          const { width, height } = el.getBoundingClientRect();
          const thickness = Number(el.getAttribute("data-thickness"));
          const layout = computeDiagonalLayout({
            corner: (el.getAttribute("data-corner") || ACTION_DEFAULTS["diagonal-banner"].corner) as BadgeCorner,
            angle: Number(el.getAttribute("data-angle")),
            distance: Number(el.getAttribute("data-distance")),
            thickness,
            width,
            height,
          });
          el.style.clipPath = layout.polygon.length
            ? `polygon(${layout.polygon.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(", ")})`
            : "polygon(0 0, 0 0, 0 0)";
          const textEl = el.querySelector<HTMLElement>(".labeler-diagonal-text");
          if (!textEl) continue;
          if (!layout.text) {
            textEl.style.display = "none";
            continue;
          }
          textEl.style.display = "";
          textEl.style.left = `${layout.text.x}px`;
          textEl.style.top = `${layout.text.y}px`;
          textEl.style.width = `${layout.text.length}px`;
          textEl.style.height = `${thickness}px`;
          textEl.style.lineHeight = `${thickness}px`;
          textEl.style.transform = `translate(-50%, -50%) rotate(${layout.text.rotation}deg)`;
        } catch (err) {
          console.warn("[Labeler] Could not lay out a diagonal banner:", err);
        }
      }
    };

    update();
    window.addEventListener("resize", update);
    this.cleanups.push(() => window.removeEventListener("resize", update));
  }

  /**
   * Stacks the top banners below each other and shifts the page down by the total height of
   * the "push-content" banners (top-banner spec §1.2). Push-content banners are stacked first,
   * so the overlay banners float over the page below them and never add to the offset. The
   * offset follows banner height changes, for example when the text wraps after a resize.
   */
  private layoutTopBanners(container: HTMLElement): void {
    const all = Array.from(container.querySelectorAll<HTMLElement>('[data-labeler-banner="top"]'));
    if (all.length === 0) return;
    const isPush = (el: HTMLElement) => el.getAttribute("data-position-mode") !== "fixed-overlay";
    const banners = [...all.filter(isPush), ...all.filter((el) => !isPush(el))];

    const update = () => {
      try {
        const heights = banners.map((el) => el.getBoundingClientRect().height);
        let stackTop = 0;
        let offset = 0;
        banners.forEach((el, i) => {
          el.style.top = `${stackTop}px`;
          stackTop += heights[i];
          if (isPush(el)) offset = stackTop;
        });
        this.pageShift.apply(Math.ceil(offset));
      } catch (err) {
        console.warn("[Labeler] Could not lay out the top banners:", err);
      }
    };

    update();

    let frame: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (frame !== null) return;
        frame = requestAnimationFrame(() => {
          frame = null;
          update();
        });
      });
      banners.forEach((el) => resizeObserver?.observe(el));
    }

    this.cleanups.push(() => {
      resizeObserver?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      this.pageShift.restore();
    });
  }
}

let indicatorRendererInstance: IndicatorRenderer | null = null;

/**
 * Returns the renderer singleton, created on first use. Lazy creation keeps a repeated run of
 * the content bundle from replacing the live Shadow DOM host at import time.
 */
export function getIndicatorRenderer(): IndicatorRenderer {
  if (!indicatorRendererInstance) {
    indicatorRendererInstance = new IndicatorRenderer();
  }
  return indicatorRendererInstance;
}
