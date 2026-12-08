import { z } from "./z";
import { bannerPositionModeSchema, ruleSchema, uiLabelsSchema } from "./labeler-rules";

// --- Trigger ---
export const triggerSchema = z.object({
  type: z.enum(["domain", "regex", "wildcard"]).default("domain"),
  pattern: z.string().optional(),
  match: z.string().optional(),
  matchType: z.enum(["exact", "subdomain", "regex"]).optional(),
  caseSensitive: z.boolean().optional(),
  /** Wildcard patterns only: `*.example.com` also matches `example.com` (subdomains spec, Apex Domain Policy). Default false. */
  includeApex: z.boolean().optional(),
});
export type Trigger = z.infer<typeof triggerSchema>;

// --- Action ---
export const actionSchema = z.object({
  type: z.enum([
    "banner",
    "page_border",
    "border",
    "tab",
    "tab_title",
    "corner_badge",
    "badge",
    "ribbon",
    "diagonal_banner",
  ]),
  position: z.enum(["top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"]).optional(),
  color: z.string().optional(),
  textColor: z.string().optional(),
  font: z.string().optional(),
  textFont: z.string().optional(),
  /** px length. A bare number (or number string) means px; diagonal banners accept a number. */
  height: z.union([z.string(), z.number()]).optional(),
  text: z.string().optional(),
  content: z.string().optional(),
  width: z.string().optional(),
  style: z.string().optional(),
  corner: z.string().optional(),
  opacity: z.number().min(0).max(1).optional(),
  mode: z.enum(["prefix", "suffix", "replace"]).optional(),
  groupTab: z.boolean().optional(),
  predicate: z.string().optional(),
  /** `false` switches this one action off. Missing means on (multiple-actions spec §3, Disabling Actions). */
  isActive: z.boolean().optional(),
  pulse: z.boolean().optional(),
  pulseDuration: z.number().positive().optional(),
  flash: z.boolean().optional(),
  /**
   * Top banners only: "push-content" shifts the whole page down by the banner height,
   * "fixed-overlay" floats the banner over the page. Missing means "push-content"
   * (top-banner spec §2).
   */
  positionMode: bannerPositionModeSchema.optional(),
  /** Diagonal banners: text size as a px length. Default "14px". */
  textSize: z.string().optional(),
  /**
   * Diagonal banners: degrees between the strip and the horizontal edge at the corner. Default 45.
   * Values outside 0–90 are kept as stored and clamped at render time (diagonal-banner spec §2).
   */
  angle: z.number().optional(),
  /** Diagonal banners: px from the corner to the near edge of the strip. Default "48px". */
  distanceFromCorner: z.union([z.string(), z.number()]).optional(),
  /** Deprecated alias for `positionMode`, read only when `positionMode` is absent. */
  pushContent: z.boolean().optional(),
});
export type Action = z.infer<typeof actionSchema>;

// --- Extraction ---
export const domainSourceVariableEnum = z.enum([
  "HOSTNAME",
  "TLD",
  "DOMAIN",
  "SUBDOMAIN_1",
  "SUBDOMAIN_2",
  "SUBDOMAIN_3",
  "SUBDOMAIN_N",
]);
export type DomainSourceVariable = z.infer<typeof domainSourceVariableEnum>;

/**
 * Maps every accepted spelling of a domain source variable to its canonical name.
 * Accepts the spec values in any case (TLD, DOMAIN, HOSTNAME, SUBDOMAIN_1..3,
 * SUBDOMAIN_N) and the legacy UI values (subdomain1, subdomain2, subdomain3,
 * subdomain_n). The legacy lowercase "domain" was the UI's "Full Domain" option,
 * so it maps to HOSTNAME, not to the registrable DOMAIN.
 * Returns undefined for an empty value or a value that is not recognised.
 */
export function normaliseDomainSourceVariable(raw: string | undefined): DomainSourceVariable | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (value === "domain") return "HOSTNAME";
  const upper = value.toUpperCase();
  const legacy = /^SUBDOMAIN_?([123N])$/.exec(upper);
  const canonical = legacy ? `SUBDOMAIN_${legacy[1]}` : upper;
  const parsed = domainSourceVariableEnum.safeParse(canonical);
  return parsed.success ? parsed.data : undefined;
}

export const domainExtractionSchema = z
  .object({
    type: z.literal("domain"),
    sourceVariable: domainSourceVariableEnum,
    subdomainIndex: z.number().int().min(1).optional(),
    targetVariable: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "targetVariable must match ^[a-zA-Z][a-zA-Z0-9_]*$"),
    defaultValue: z.string().optional(),
    id: z.string().optional(),
    source: z.string().optional(),
    variable: z.string().optional(),
    paramKey: z.string().optional(),
    key: z.string().optional(),
    subdomainLevel: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.sourceVariable === "SUBDOMAIN_N") {
        return typeof data.subdomainIndex === "number" && data.subdomainIndex >= 1;
      }
      return true;
    },
    {
      message: "subdomainIndex is required and must be an integer >= 1 when sourceVariable is SUBDOMAIN_N",
      path: ["subdomainIndex"],
    }
  );
export type DomainExtraction = z.infer<typeof domainExtractionSchema>;

export const genericExtractionSchema = z.object({
  type: z.string().optional(),
  sourceVariable: z.string().optional(),
  subdomainIndex: z.number().int().min(1).optional(),
  targetVariable: z.string().optional(),
  variable: z.string().optional(),
  source: z.string().optional(),
  paramKey: z.string().optional(),
  key: z.string().optional(),
  pattern: z.string().optional(),
  /**
   * Regex capture group (specs/02-extract/url/regex-capture). Declared so that parsing a stored
   * configuration does not strip it (Zod drops undeclared keys), and a later save keeps it.
   */
  captureIndex: z.number().int().min(0).optional(),
  jsonPath: z.string().optional(),
  /**
   * Meta extraction attribute (specs/02-extract/meta-tag). Kept as any string so that a stored
   * configuration never fails to load; the engine treats anything but "property" as "name".
   */
  metaAttribute: z.string().optional(),
  defaultValue: z.string().optional(),
  id: z.string().optional(),
  subdomainLevel: z.string().optional(),
});

/**
 * A stored Pattern: kept as typed (spaces can be part of a regex), but never empty or only
 * whitespace, because the editor removes such a pattern (specs/06-user-interface/spec.md, Stage 2).
 */
const storedPatternSchema = z.string().refine((p) => p.trim() !== "", "Pattern must not be empty.");

/**
 * The standard stored form of a web storage extraction (specs/02-extract/spec.md §2), as the
 * side panel saves it. Stored configurations may still use the legacy `source` field or another
 * casing of `type`; those parse through `genericExtractionSchema`.
 */
export const storageExtractionSchema = z.object({
  type: z.enum(["localStorage", "sessionStorage"]),
  key: z.string().trim().min(1, "Storage key is required."),
  jsonPath: z.string().min(1).optional(),
  pattern: storedPatternSchema.optional(),
  defaultValue: z.string().optional(),
  targetVariable: z.string(),
  id: z.string().optional(),
});
export type StorageExtraction = z.infer<typeof storageExtractionSchema>;

/**
 * The standard stored form of a cookie extraction (specs/02-extract/cookies/spec.md), as the
 * side panel saves it. `pattern` is applied after `jsonPath`. Stored configurations may still use
 * the legacy `source: "cookie"` field or another casing of `type`; those parse through
 * `genericExtractionSchema`.
 */
export const cookieExtractionSchema = z.object({
  type: z.literal("cookie"),
  key: z.string().trim().min(1, "Cookie name is required."),
  jsonPath: z.string().min(1).optional(),
  pattern: storedPatternSchema.optional(),
  defaultValue: z.string().optional(),
  targetVariable: z.string(),
  id: z.string().optional(),
});
export type CookieExtraction = z.infer<typeof cookieExtractionSchema>;

/**
 * The standard stored form of a meta tag extraction (specs/02-extract/meta-tag/spec.md), as the
 * side panel saves it. `metaAttribute` is omitted for the default "name".
 */
export const metaExtractionSchema = z.object({
  type: z.literal("meta"),
  key: z.string().trim().min(1, "Meta name is required."),
  metaAttribute: z.enum(["name", "property"]).optional(),
  pattern: storedPatternSchema.optional(),
  defaultValue: z.string().optional(),
  targetVariable: z.string(),
  id: z.string().optional(),
});
export type MetaExtraction = z.infer<typeof metaExtractionSchema>;

export const extractionSchema = z.union([domainExtractionSchema, genericExtractionSchema]);
export type Extraction = z.infer<typeof extractionSchema>;

// --- Transformation (specs/03-transform/spec.md §2) ---
/** A bare variable name, stored without the `$` prefix. */
export const variableNameSchema = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Variable names must match ^[a-zA-Z][a-zA-Z0-9_]*$ (no $ prefix)");

const stepBase = {
  id: z.string().min(1, "Step id is required"),
  sourceVariable: variableNameSchema,
  targetVariable: variableNameSchema.optional(),
};

const regexFlagsSchema = z
  .string()
  .regex(/^[gimsu]*$/, "Regex flags may only contain g, i, m, s and u")
  .refine((f) => new Set(f).size === f.length, "Each regex flag may appear only once");

/**
 * One transformation step: exactly one operation, discriminated by `operation`.
 * Each member is strict, so a step that carries a parameter of another operation
 * fails validation. Parameter defaults are applied by the engine, not stored.
 */
export const transformationSchema = z.discriminatedUnion("operation", [
  z.strictObject({ ...stepBase, operation: z.literal("to-upper") }),
  z.strictObject({ ...stepBase, operation: z.literal("to-lower") }),
  z.strictObject({ ...stepBase, operation: z.literal("capitalize") }),
  z.strictObject({ ...stepBase, operation: z.literal("trim") }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("split-take"),
    delimiter: z.string().min(1).optional(),
    side: z.enum(["left", "right"]).optional(),
    count: z.number().int().min(1).optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("slice"),
    start: z.number().int().optional(),
    end: z.number().int().optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("truncate"),
    length: z.number().int().min(1).optional(),
    suffix: z.string().optional(),
  }),
  z.strictObject({ ...stepBase, operation: z.literal("replace"), search: z.string(), replacement: z.string().optional() }),
  z.strictObject({ ...stepBase, operation: z.literal("replace-all"), search: z.string(), replacement: z.string().optional() }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("regex-replace"),
    pattern: z.string(),
    replacement: z.string().optional(),
    flags: regexFlagsSchema.optional(),
  }),
  z.strictObject({ ...stepBase, operation: z.literal("url-decode"), plusAsSpace: z.boolean().optional() }),
  z.strictObject({ ...stepBase, operation: z.literal("base64-decode") }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("lookup"),
    map: z.record(z.string(), z.string()),
    default: z.string().optional(),
    caseSensitive: z.boolean().optional(),
  }),
]);
export type Transformation = z.infer<typeof transformationSchema>;
export type TransformationOperation = Transformation["operation"];

/** The transformations list: step ids must be unique within one configuration. */
export const transformationsSchema = z.array(transformationSchema).superRefine((steps, ctx) => {
  const seen = new Set<string>();
  steps.forEach((step, index) => {
    if (seen.has(step.id)) {
      ctx.addIssue({ code: "custom", path: [index, "id"], message: `Duplicate step id "${step.id}"` });
    }
    seen.add(step.id);
  });
});

// --- Configuration ---
export const configurationSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Configuration name is required"),
  isActive: z.boolean().optional().default(true),
  enabled: z.boolean().optional(),
  triggers: z.array(triggerSchema).optional().default([]),
  extractions: z.array(extractionSchema).optional().default([]),
  transformations: transformationsSchema.optional().default([]),
  actions: z.array(actionSchema).optional().default([]),
  // Backwards compatibility with legacy Label
  rules: z.array(ruleSchema).optional(),
  uiLabels: uiLabelsSchema.optional(),
});
export type Configuration = z.infer<typeof configurationSchema>;

/** A new, unique configuration id. */
export const newConfigurationId = (): string =>
  `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
