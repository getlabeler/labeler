import { z } from "./z";

// --- Enums ---

export const dataSourceSchema = z.enum([
  "hostname",
  "path",
  "query",
  "cookie",
  "localStorage",
  "sessionStorage",
]);
export type DataSource = z.infer<typeof dataSourceSchema>;

export const operatorSchema = z.enum([
  "=",
  "<",
  ">",
  "<=",
  ">=",
  "contains",
]);
export type Operator = z.infer<typeof operatorSchema>;

export const combinatorSchema = z.enum(["and", "or"]);
export type Combinator = z.infer<typeof combinatorSchema>;

export const bannerTypeSchema = z.enum([
  "corner_banner",
  "top_banner",
  "bottom_banner",
  "browser_tab",
  "page_border",
  "diagonal_banner",
]);
export type BannerType = z.infer<typeof bannerTypeSchema>;

/** Viewport corner for a corner badge (specs/04-action/corner-badges/spec.md). */
export const badgeCornerSchema = z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]);
export type BadgeCorner = z.infer<typeof badgeCornerSchema>;

// --- Banner Content (discriminated union) ---

export const staticContentSchema = z.object({
  type: z.literal("static"),
  text: z.string(),
});
export type StaticContent = z.infer<typeof staticContentSchema>;

export const accessorContentSchema = z.object({
  type: z.literal("accessor"),
  path: z.string(),
});
export type AccessorContent = z.infer<typeof accessorContentSchema>;

/**
 * Safe string interpolation template (e.g. "Cluster: {{path}} - {{hostname}}")
 * Recommended for Manifest V3 compliance to avoid CSP eval violations.
 */
export const templateContentSchema = z.object({
  type: z.literal("template"),
  template: z.string(),
});
export type TemplateContent = z.infer<typeof templateContentSchema>;

/**
 * @deprecated Raw JavaScript expressions violate Manifest V3 CSP unless run in sandboxed contexts.
 * Prefer `template` or `accessor` for dynamic content.
 */
export const javascriptContentSchema = z.object({
  type: z.literal("javascript"),
  expression: z.string(),
});
export type JavascriptContent = z.infer<typeof javascriptContentSchema>;

export const bannerContentSchema = z.discriminatedUnion("type", [
  staticContentSchema,
  accessorContentSchema,
  templateContentSchema,
  javascriptContentSchema,
]);
export type BannerContent = z.infer<typeof bannerContentSchema>;

// --- Rule ---

export const ruleSchema = z.object({
  dataSource: dataSourceSchema,
  accessor: z.string(),
  operator: operatorSchema,
  value: z.string(),
  combinator: combinatorSchema.optional(),
});
export type Rule = z.infer<typeof ruleSchema>;

// --- Banner ---

/** How a top banner relates to the page: shift the page down, or float over it. */
export const bannerPositionModeSchema = z.enum(["push-content", "fixed-overlay"]);
export type BannerPositionMode = z.infer<typeof bannerPositionModeSchema>;

export const bannerSchema = z.object({
  type: bannerTypeSchema,
  color: z.string(),
  opacity: z.number().min(0).max(1),
  content: bannerContentSchema,
  bannerSize: z.string(),
  textSize: z.string(),
  textFont: z.string(),
  pulse: z.boolean().optional(),
  pulseDuration: z.number().positive().optional(),
  flash: z.boolean().optional(),
  textColor: z.string().optional(),
  height: z.string().optional(),
  /** Only used by `corner_banner`. Defaults to "top-right" when absent. */
  corner: badgeCornerSchema.optional(),
  /** Only used by `top_banner`. Missing means "push-content". */
  positionMode: bannerPositionModeSchema.optional(),
  /** Only used by `diagonal_banner`: resolved angle in degrees, clamped to 0–90. */
  angle: z.number().optional(),
  /** Only used by `diagonal_banner`: resolved px distance from the corner, ≥ 0. */
  distanceFromCorner: z.number().optional(),
});
export type Banner = z.infer<typeof bannerSchema>;

// --- UILabels ---

export const uiLabelsSchema = z.object({
  banners: z.array(bannerSchema),
});
export type UILabels = z.infer<typeof uiLabelsSchema>;

// --- Label ---

export const labelSchema = z.object({
  id: z.string(),
  name: z.string(),
  folder: z.string().optional(),
  isActive: z.boolean().default(true),
  rules: z.array(ruleSchema),
  uiLabels: uiLabelsSchema,
});
export type Label = z.infer<typeof labelSchema>;

// --- Root ---

export const labelerRulesSchema = z.object({
  labels: z.array(labelSchema),
});
export type LabelerRules = z.infer<typeof labelerRulesSchema>;
