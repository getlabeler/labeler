import type { Banner, BannerContent, DataSource } from "../../schema/labeler-rules";
import type { Action, Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { extractValue } from "../context/page-context";

export interface ResolvedBanner {
  banner: Banner;
  text: string;
  labelName: string;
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
        if (ctx.variables) {
          if (ctx.variables[match] !== undefined) return ctx.variables[match] ?? "";
          const stripped = match.startsWith("$") ? match.slice(1) : match;
          if (ctx.variables[stripped] !== undefined) return ctx.variables[stripped] ?? "";
          const prepended = `$${match}`;
          if (ctx.variables[prepended] !== undefined) return ctx.variables[prepended] ?? "";
        }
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
    // Check extracted variables
    if (ctx.variables) {
      if (ctx.variables[match] !== undefined) return ctx.variables[match] ?? "";
      const stripped = match.startsWith("$") ? match.slice(1) : match;
      if (ctx.variables[stripped] !== undefined) return ctx.variables[stripped] ?? "";
      const prepended = `$${match}`;
      if (ctx.variables[prepended] !== undefined) return ctx.variables[prepended] ?? "";
    }
    // Check URL query parameters
    if (params.has(match)) return params.get(match) || "";
    if (match === "environment" && params.has("env")) return params.get("env") || "";
    if (match === "hostname") return ctx.hostname;
    if (match === "path") return ctx.pathname;
    return extractValue("query", match, ctx) ?? "";
  });
}

/**
 * Maps a pipeline Action to a concrete ResolvedBanner for the renderer.
 */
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
    const bannerType = action.position === "bottom" ? "bottom_banner" : "top_banner";
    return {
      banner: {
        type: bannerType,
        color: action.color || "#dc2626",
        opacity: action.opacity !== undefined ? action.opacity : 1,
        content: { type: "static", text: resolvedText },
        bannerSize: action.height || "medium",
        textSize: "14px",
        textFont: action.textFont || action.font || "sans-serif",
        textColor: action.textColor || "#ffffff",
        height: action.height,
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
      },
      text: resolvedText,
      labelName: conf.name,
    };
  }

  return null;
}
