/**
 * Plain schema constants, enum tuples, type guards, and centralized defaults with no Zod import.
 * The content script runs on every page, so engine and content code import these instead of
 * the Zod schemas (CLAUDE.md). All Zod schemas in configuration.ts are built from these same
 * tuples so runtime parsing and JSON Schema always match 1:1.
 */

export const SCHEMA_VERSION = 1 as const;
export const LIBRARY_KEY = "library" as const;
export const VALIDATED_COPY_KEY = "configurations_validated" as const;
/** Bump whenever the validated copy format or v1 schema output changes incompatibly. */
export const VALIDATED_COPY_VERSION = 2 as const;

// --- Triggers ---

export const REGEX_TARGETS = ["url", "host", "path"] as const;
export type RegexTarget = (typeof REGEX_TARGETS)[number];

// --- Extractions ---

export const DOMAIN_PARTS = ["tld", "domain"] as const;
export type DomainPart = (typeof DOMAIN_PARTS)[number];

export const URL_PARTS = ["href", "hostname", "pathname", "port", "hash"] as const;
export type UrlPart = (typeof URL_PARTS)[number];

export const META_ATTRIBUTES = ["name", "property"] as const;
export type MetaAttribute = (typeof META_ATTRIBUTES)[number];

// --- Transformations ---

export const SPLIT_SIDES = ["left", "right"] as const;
export type SplitSide = (typeof SPLIT_SIDES)[number];

// --- Actions ---

/** Viewport corner for a corner badge or diagonal banner. */
export const BADGE_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type BadgeCorner = (typeof BADGE_CORNERS)[number];

export function isBadgeCorner(value: unknown): value is BadgeCorner {
  return typeof value === "string" && (BADGE_CORNERS as readonly string[]).includes(value);
}

export const BANNER_POSITIONS = ["top", "bottom"] as const;
export type BannerPosition = (typeof BANNER_POSITIONS)[number];

export const BANNER_POSITION_MODES = ["push-content", "fixed-overlay"] as const;
export type BannerPositionMode = (typeof BANNER_POSITION_MODES)[number];

export const BORDER_STYLES = ["solid", "dashed", "double"] as const;
export type BorderStyle = (typeof BORDER_STYLES)[number];

export const TAB_MODES = ["prefix", "suffix", "replace"] as const;
export type TabMode = (typeof TAB_MODES)[number];

// --- Helpers ---

/** Bare variable name pattern (stored without the `$` prefix). */
export const VARIABLE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/** Strict v1 template interpolation token (`{{$NAME}}`). */
export const TEMPLATE_TOKEN_RE = /\{\{\s*\$([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;

/** Returns the first duplicate flag character in a regex flags string, or undefined if all flags are unique. */
export function findDuplicateRegexFlag(flags: string): string | undefined {
  const seen = new Set<string>();
  for (const ch of flags) {
    if (seen.has(ch)) return ch;
    seen.add(ch);
  }
  return undefined;
}

/** Returns true unless `enabled` is explicitly `false`. */
export function isEnabled(item: { enabled?: boolean }): boolean {
  return item.enabled !== false;
}

// --- Centralized Defaults ---

export const TRIGGER_DEFAULTS = {
  includeSubdomains: false,
  regexTarget: "url",
  caseSensitive: false,
} as const;

export const EXTRACTION_DEFAULTS = {
  subdomainIndex: 1,
  metaAttribute: "name",
} as const;

export const TRANSFORMATION_DEFAULTS = {
  splitTake: { delimiter: "-", side: "left", count: 1 },
  slice: { start: 0 },
  truncate: { length: 20, suffix: "..." },
  replace: { replacement: "" },
  regexReplace: { replacement: "", flags: "g" },
  urlDecode: { plusAsSpace: false },
  lookup: { caseSensitive: false },
  coalesce: { skipEmpty: false },
} as const;

export const ACTION_DEFAULTS = {
  banner: {
    position: "top",
    positionMode: "push-content",
    color: "#dc2626",
    textColor: "#ffffff",
    opacity: 1,
    textFont: "sans-serif",
    textSize: 14,
  },
  "diagonal-banner": {
    corner: "top-right",
    color: "#dc2626",
    textColor: "#ffffff",
    opacity: 1,
    textFont: "sans-serif",
    textSize: 14,
    height: 32,
    angle: 45,
    distanceFromCorner: 48,
  },
  "corner-badge": {
    corner: "top-right",
    color: "#2e7d32",
    textColor: "#ffffff",
    opacity: 1,
    textFont: "sans-serif",
    textSize: 12,
  },
  "page-border": {
    color: "#dc2626",
    width: 4,
    style: "solid",
    opacity: 1,
    pulse: false,
    pulseDuration: 3,
    flash: false,
  },
  "browser-tab": {
    mode: "prefix",
    groupTab: false,
  },
} as const;
