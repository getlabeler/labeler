import type { BadgeCorner, Banner, BannerContent, BannerPositionMode, DataSource } from "../../schema/labeler-rules";
import { badgeCornerSchema } from "../../schema/labeler-rules";
import type { Action, Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { extractValue } from "../context/page-context";
import { DIAGONAL_DEFAULTS, resolveDiagonalSettings } from "./diagonal-banner";

export interface ResolvedBanner {
  banner: Banner;
  text: string;
  labelName: string;
}

/**
 * Looks up a template token among the extracted variables, accepting `name`,
 * `$name` and bare `name` spellings. A variable counts as declared when its key
 * is present, even if its value is `undefined` (spec 02-extract §5: "not set"
 * is distinct from ""). Declared-but-unset variables resolve to "" and must not
 * fall through to other sources such as same-named query parameters.
 * Returns `null` only when the token is not a declared variable.
 */
function lookupDeclaredVariable(
  token: string,
  ctx: PageEvaluationContext
): string | null {
  const vars = ctx.variables;
  if (!vars) return null;
  const stripped = token.startsWith("$") ? token.slice(1) : token;
  for (const name of [token, stripped, `$${stripped}`]) {
    if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name] ?? "";
  }
  return null;
}

/**
 * Resolves dynamic banner text using safe template interpolation.
 */
export function resolveBannerText(
  content: BannerContent,
  ctx: PageEvaluationContext
): string {
  switch (content.type) {
    case "static":
      return content.text;
    case "accessor": {
      const [source, ...rest] = content.path.split(".");
      const key = rest.join(".");
      return extractValue(source as DataSource, key, ctx) ?? "";
    }
    case "template": {
      return content.template.replace(/\{\{\s*([$a-zA-Z0-9_.-]+)\s*\}\}/g, (_, match) => {
        const declared = lookupDeclaredVariable(match, ctx);
        if (declared !== null) return declared;
        if (match === "hostname") return ctx.hostname;
        if (match === "path") return ctx.pathname;
        const [src, ...restKey] = match.split(".");
        const k = restKey.join(".");
        return extractValue(src as DataSource, k, ctx) ?? "";
      });
    }
    case "javascript":
      return `[Expr: ${content.expression}]`;
    default:
      return "";
  }
}

/**
 * Interpolates simple template strings like "ENV: {{environment}}" or "$VAR".
 */
export function interpolateString(
  str: string,
  ctx: PageEvaluationContext
): string {
  const params = new URLSearchParams(ctx.search);
  return str.replace(/\{\{\s*([$a-zA-Z0-9_.-]+)\s*\}\}/g, (_, match) => {
    // Extracted variables take precedence; a declared-but-undefined variable
    // renders "" and never falls back to a same-named query parameter.
    const declared = lookupDeclaredVariable(match, ctx);
    if (declared !== null) return declared;
    // Undeclared tokens: legacy fallback to URL query parameters
    if (params.has(match)) return params.get(match) || "";
    if (match === "environment" && params.has("env")) return params.get("env") || "";
    if (match === "hostname") return ctx.hostname;
    if (match === "path") return ctx.pathname;
    return extractValue("query", match, ctx) ?? "";
  });
}

const DEFAULT_BADGE_CORNER: BadgeCorner = "top-right";

/**
 * Resolves the corner of a corner badge. The spec field is `corner`; the side panel also
 * writes `position`, which older configurations may carry alone. Unknown values fall back
 * to the default corner (top-right).
 */
function resolveBadgeCorner(action: Action): BadgeCorner {
  for (const candidate of [action.corner, action.position]) {
    const parsed = badgeCornerSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
  }
  return DEFAULT_BADGE_CORNER;
}

/**
 * Maps a pipeline Action to a concrete ResolvedBanner for the renderer.
 */
/**
 * Resolves how a top banner relates to the page (top-banner spec §2). `positionMode` wins.
 * The deprecated `pushContent` flag is read only when `positionMode` is absent.
 * With neither field the banner shifts the page down.
 */
export function resolveBannerPositionMode(action: Action): BannerPositionMode {
  if (action.positionMode) return action.positionMode;
  if (action.pushContent === false) return "fixed-overlay";
  return "push-content";
}

export function resolveActionToBanner(
  action: Action,
  conf: Configuration,
  ctx: PageEvaluationContext
): ResolvedBanner | null {
  const rawText = action.text || action.content || conf.name;
  const resolvedText = interpolateString(rawText, ctx);

  if (action.type === "page_border" || action.type === "border") {
    return {
      banner: {
        type: "page_border",
        color: action.color || "red",
        opacity: action.opacity !== undefined ? action.opacity : 1,
        content: { type: "static", text: "" },
        bannerSize: action.width || "4px",
        textSize: "14px",
        textFont: "sans-serif",
        pulse: Boolean(action.pulse),
        pulseDuration: action.pulseDuration !== undefined ? action.pulseDuration : 3,
        flash: Boolean(action.flash),
      },
      text: "",
      labelName: conf.name,
    };
  }

  if (action.type === "banner") {
    const height = action.height === undefined ? undefined : String(action.height);
    const bannerType = action.position === "bottom" ? "bottom_banner" : "top_banner";
    return {
      banner: {
        type: bannerType,
        color: action.color || "#dc2626",
        opacity: action.opacity !== undefined ? action.opacity : 1,
        content: { type: "static", text: resolvedText },
        bannerSize: height || "medium",
        textSize: "14px",
        textFont: action.textFont || action.font || "sans-serif",
        textColor: action.textColor || "#ffffff",
        height,
        ...(bannerType === "top_banner" ? { positionMode: resolveBannerPositionMode(action) } : {}),
      },
      text: resolvedText,
      labelName: conf.name,
    };
  }

  if (action.type === "corner_badge" || action.type === "badge") {
    return {
      banner: {
        type: "corner_banner",
        color: action.color || "#2e7d32",
        opacity: action.opacity ?? 1,
        content: { type: "static", text: resolvedText },
        bannerSize: "small",
        textSize: "12px",
        textFont: "sans-serif",
        textColor: action.textColor || "#ffffff",
        corner: resolveBadgeCorner(action),
      },
      text: resolvedText,
      labelName: conf.name,
    };
  }

  if (action.type === "diagonal_banner") {
    const settings = resolveDiagonalSettings(action);
    return {
      banner: {
        type: "diagonal_banner",
        color: action.color || DIAGONAL_DEFAULTS.color,
        opacity: action.opacity ?? DIAGONAL_DEFAULTS.opacity,
        content: { type: "static", text: resolvedText },
        bannerSize: `${settings.height}px`,
        textSize: `${settings.textSize}px`,
        textFont: action.textFont || action.font || DIAGONAL_DEFAULTS.textFont,
        textColor: action.textColor || DIAGONAL_DEFAULTS.textColor,
        height: `${settings.height}px`,
        corner: settings.corner,
        angle: settings.angle,
        distanceFromCorner: settings.distanceFromCorner,
      },
      text: resolvedText,
      labelName: conf.name,
    };
  }

  return null;
}
