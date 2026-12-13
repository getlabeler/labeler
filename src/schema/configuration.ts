import { z } from "./z";
import {
  BADGE_CORNERS,
  BANNER_POSITIONS,
  BANNER_POSITION_MODES,
  BORDER_STYLES,
  DOMAIN_PARTS,
  META_ATTRIBUTES,
  REGEX_TARGETS,
  SPLIT_SIDES,
  TAB_MODES,
  URL_PARTS,
  VARIABLE_NAME_RE,
} from "./values";

/** Non-blank string validated without mutating whitespace (`pattern: "\\S"` in JSON Schema). */
const nonBlankString = (message: string) => z.string().regex(/\S/, message);

/** A bare variable name, stored without the `$` prefix. */
export const variableNameSchema = z
  .string()
  .regex(VARIABLE_NAME_RE, "Variable names must match ^[a-zA-Z][a-zA-Z0-9_]*$ (no $ prefix)");

/** Named capture group selector matching RE2 named-group syntax (`(?<name>...)` / `(?P<name>...)`). */
const captureNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_]+$/, "Capture group name must contain only letters, digits, and underscores.");

/** Positional capture group (`0` = whole match, `1+` = numbered group) or named group. */
export const captureGroupSchema = z.union([z.number().int().min(0), captureNameSchema]);
export type CaptureGroup = z.infer<typeof captureGroupSchema>;

/** Optional RE2 regex capture applied after reading (and after `jsonPath` if set). */
export const regexCaptureSchema = z.strictObject({
  pattern: nonBlankString("Capture pattern must not be blank"),
  group: captureGroupSchema.optional(),
});
export type RegexCapture = z.infer<typeof regexCaptureSchema>;

// --- Stage 1: Triggers ---

export const triggerSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("host"),
    pattern: nonBlankString("Trigger pattern must not be blank"),
    includeSubdomains: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal("regex"),
    pattern: nonBlankString("Trigger pattern must not be blank"),
    target: z.enum(REGEX_TARGETS).optional(),
    caseSensitive: z.boolean().optional(),
  }),
]);
export type Trigger = z.infer<typeof triggerSchema>;

// --- Stage 2: Extractions ---

const extractionBase = {
  id: nonBlankString("Extraction id must not be blank").optional(),
  targetVariable: variableNameSchema,
  defaultValue: z.string().optional(),
  capture: regexCaptureSchema.optional(),
};

export const extractionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...extractionBase,
    type: z.literal("domain"),
    part: z.enum(DOMAIN_PARTS),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("subdomain"),
    index: z.number().int().min(1).optional(),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("url"),
    part: z.enum(URL_PARTS),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("query"),
    key: nonBlankString("Query parameter key must not be blank"),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("cookie"),
    key: nonBlankString("Cookie name must not be blank"),
    jsonPath: nonBlankString("JSON path must not be blank").optional(),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("local-storage"),
    key: nonBlankString("Storage key must not be blank"),
    jsonPath: nonBlankString("JSON path must not be blank").optional(),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("session-storage"),
    key: nonBlankString("Storage key must not be blank"),
    jsonPath: nonBlankString("JSON path must not be blank").optional(),
  }),
  z.strictObject({
    ...extractionBase,
    type: z.literal("meta"),
    key: nonBlankString("Meta key must not be blank"),
    attribute: z.enum(META_ATTRIBUTES).optional(),
    jsonPath: nonBlankString("JSON path must not be blank").optional(),
  }),
  // The page's own title (specs/02-extract/title/spec.md): no key, one title per page.
  z.strictObject({
    ...extractionBase,
    type: z.literal("title"),
  }),
]);
export type Extraction = z.infer<typeof extractionSchema>;

// --- Stage 3: Transformations ---

const stepBase = {
  id: nonBlankString("Step id must not be blank"),
  sourceVariable: variableNameSchema,
  targetVariable: variableNameSchema.optional(),
};

const regexFlagsSchema = z.string().regex(/^[gimsu]*$/, "Regex flags may only contain g, i, m, s and u");

/**
 * One transformation step: exactly one operation, discriminated by `operation`.
 * Each member is strict; duplicate step IDs and duplicate regex flags are checked in Layer 2 (`validate.ts`).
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
    side: z.enum(SPLIT_SIDES).optional(),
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
  z.strictObject({
    ...stepBase,
    operation: z.literal("replace"),
    search: z.string(),
    replacement: z.string().optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("replace-all"),
    search: z.string(),
    replacement: z.string().optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("regex-replace"),
    pattern: z.string(),
    replacement: z.string().optional(),
    flags: regexFlagsSchema.optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("url-decode"),
    plusAsSpace: z.boolean().optional(),
  }),
  z.strictObject({ ...stepBase, operation: z.literal("base64-decode") }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("lookup"),
    map: z.record(z.string(), z.string()),
    default: z.string().optional(),
    caseSensitive: z.boolean().optional(),
  }),
  z.strictObject({
    ...stepBase,
    operation: z.literal("coalesce"),
    others: z.array(variableNameSchema).min(1, "At least one fallback variable is required"),
    skipEmpty: z.boolean().optional(),
  }),
]);
export type Transformation = z.infer<typeof transformationSchema>;
export type TransformationOperation = Transformation["operation"];

export const transformationsSchema = z.array(transformationSchema);

// --- Stage 4: Actions ---

const actionBase = {
  id: nonBlankString("Action id must not be blank").optional(),
  enabled: z.boolean().optional(),
  predicate: z.string().optional(),
};

const textActionProps = {
  text: nonBlankString("Action text must not be blank"),
  color: z.string().optional(),
  textColor: z.string().optional(),
  opacity: z.number().min(0).max(1).optional(),
  textFont: z.string().optional(),
  textSize: z.number().positive().optional(),
};

export const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...actionBase,
    ...textActionProps,
    type: z.literal("banner"),
    position: z.enum(BANNER_POSITIONS).optional(),
    positionMode: z.enum(BANNER_POSITION_MODES).optional(),
    height: z.number().positive().optional(),
  }),
  z.strictObject({
    ...actionBase,
    ...textActionProps,
    type: z.literal("diagonal-banner"),
    corner: z.enum(BADGE_CORNERS).optional(),
    height: z.number().positive().optional(),
    angle: z.number().min(0).max(90).optional(),
    distanceFromCorner: z.number().min(0).optional(),
  }),
  z.strictObject({
    ...actionBase,
    ...textActionProps,
    type: z.literal("corner-badge"),
    corner: z.enum(BADGE_CORNERS).optional(),
  }),
  z.strictObject({
    ...actionBase,
    type: z.literal("page-border"),
    color: z.string().optional(),
    width: z.number().positive().optional(),
    style: z.enum(BORDER_STYLES).optional(),
    opacity: z.number().min(0).max(1).optional(),
    pulse: z.boolean().optional(),
    pulseDuration: z.number().positive().optional(),
    flash: z.boolean().optional(),
  }),
  z.strictObject({
    ...actionBase,
    type: z.literal("browser-tab"),
    text: nonBlankString("Action text must not be blank"),
    mode: z.enum(TAB_MODES).optional(),
    color: z.string().optional(),
    groupTab: z.boolean().optional(),
  }),
]);
export type Action = z.infer<typeof actionSchema>;

// --- Configuration ---

export const configurationSchema = z.strictObject({
  id: nonBlankString("Configuration id must not be blank"),
  name: nonBlankString("Configuration name must not be blank"),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  triggers: z.array(triggerSchema).min(1, "At least one trigger is required"),
  extractions: z.array(extractionSchema).optional(),
  transformations: transformationsSchema.optional(),
  actions: z.array(actionSchema).optional(),
});
export type Configuration = z.infer<typeof configurationSchema>;

/** A new, unique configuration id. */
export const newConfigurationId = (): string =>
  `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
