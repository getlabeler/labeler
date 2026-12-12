import type { Action, Configuration } from "../../schema/configuration";
import { ACTION_DEFAULTS, isBadgeCorner } from "../../schema/values";
import type { PageEvaluationContext } from "../context/page-context";
import { DIAGONAL_DEFAULTS, resolveDiagonalSettings } from "./diagonal-banner";
import type { BadgeCorner, BannerPositionMode, ResolvedBanner } from "./resolved-indicator";

export type { ResolvedBanner };

const TEMPLATE_TOKEN_RE = /\{\{\s*\$([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;

/**
 * Interpolates strict v1 `{{$NAME}}` template tokens strictly from declared variables
 * in `ctx.variables` (specs/04-action/spec.md §1.4).
 *
 * - Declared variable with string value -> that value.
 * - Missing (`undefined`) or undeclared `{{$NAME}}` -> `""` (never `"undefined"`).
 * - No implicit template reads (`{{hostname}}`, `{{path}}`, `?env=`, bare query params, etc.).
 */
export function interpolateString(str: string, ctx: PageEvaluationContext): string {
  const vars = ctx.variables;
  return str.replace(TEMPLATE_TOKEN_RE, (_match, name: string) => {
    if (!vars || !Object.prototype.hasOwnProperty.call(vars, name)) {
      return "";
    }
    return vars[name] ?? "";
  });
}

/**
 * Resolves how a top banner relates to the page (top-banner spec §2).
 * Defaults to `"push-content"` from `ACTION_DEFAULTS.banner.positionMode`.
 */
export function resolveBannerPositionMode(
  action: Extract<Action, { type: "banner" }>
): BannerPositionMode {
  return action.positionMode ?? ACTION_DEFAULTS.banner.positionMode;
}

/**
 * Maps a canonical v1 pipeline Action to a concrete ResolvedBanner for the renderer.
 * Returns null for non-DOM actions (`"browser-tab"`).
 */
export function resolveActionToBanner(
  action: Action,
  conf: Configuration,
  ctx: PageEvaluationContext
): ResolvedBanner | null {
  switch (action.type) {
    case "page-border": {
      const d = ACTION_DEFAULTS["page-border"];
      const width = action.width ?? d.width;
      return {
        banner: {
          type: "page_border",
          color: action.color || d.color,
          opacity: action.opacity ?? d.opacity,
          content: { type: "static", text: "" },
          bannerSize: `${width}px`,
          borderStyle: action.style ?? d.style,
          textSize: "14px",
          textFont: "sans-serif",
          pulse: action.pulse ?? d.pulse,
          pulseDuration: action.pulseDuration ?? d.pulseDuration,
          flash: action.flash ?? d.flash,
        },
        text: "",
        labelName: conf.name,
      };
    }

    case "banner": {
      const d = ACTION_DEFAULTS.banner;
      const resolvedText = interpolateString(action.text, ctx);
      const position = action.position ?? d.position;
      const bannerType = position === "bottom" ? "bottom_banner" : "top_banner";
      const height = action.height === undefined ? undefined : `${action.height}px`;
      const textSize = `${action.textSize ?? d.textSize}px`;
      return {
        banner: {
          type: bannerType,
          color: action.color || d.color,
          opacity: action.opacity ?? d.opacity,
          content: { type: "static", text: resolvedText },
          bannerSize: height || "medium",
          textSize,
          textFont: action.textFont || d.textFont,
          textColor: action.textColor || d.textColor,
          height,
          ...(bannerType === "top_banner" ? { positionMode: resolveBannerPositionMode(action) } : {}),
        },
        text: resolvedText,
        labelName: conf.name,
      };
    }

    case "corner-badge": {
      const d = ACTION_DEFAULTS["corner-badge"];
      const resolvedText = interpolateString(action.text, ctx);
      const corner: BadgeCorner = isBadgeCorner(action.corner) ? action.corner : d.corner;
      const textSize = `${action.textSize ?? d.textSize}px`;
      return {
        banner: {
          type: "corner_banner",
          color: action.color || d.color,
          opacity: action.opacity ?? d.opacity,
          content: { type: "static", text: resolvedText },
          bannerSize: "small",
          textSize,
          textFont: action.textFont || d.textFont,
          textColor: action.textColor || d.textColor,
          corner,
        },
        text: resolvedText,
        labelName: conf.name,
      };
    }

    case "diagonal-banner": {
      const d = DIAGONAL_DEFAULTS;
      const resolvedText = interpolateString(action.text, ctx);
      const settings = resolveDiagonalSettings(action);
      return {
        banner: {
          type: "diagonal_banner",
          color: action.color || d.color,
          opacity: action.opacity ?? d.opacity,
          content: { type: "static", text: resolvedText },
          bannerSize: `${settings.height}px`,
          textSize: `${settings.textSize}px`,
          textFont: action.textFont || d.textFont,
          textColor: action.textColor || d.textColor,
          height: `${settings.height}px`,
          corner: settings.corner,
          angle: settings.angle,
          distanceFromCorner: settings.distanceFromCorner,
        },
        text: resolvedText,
        labelName: conf.name,
      };
    }

    case "browser-tab":
    default:
      return null;
  }
}
