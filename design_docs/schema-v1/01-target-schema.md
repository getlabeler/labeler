# Target Configuration Schema (v1)

This document specifies the canonical **v1** schema for Labeler. All object types use `z.strictObject` (`additionalProperties: false` in JSON Schema), optional fields omit Zod `.default()` (all defaults live in `src/schema/values.ts`), non-blank strings use `z.string().regex(/\S/)` (no `.trim()` mutation on parse), and all discriminators/enums use `kebab-case`.

---

## 1. File Envelope (`ConfigurationFile`) & Storage

Used for Import/Export files (`labeler-config.json`), Git-tracked files, single-config Share exports, the payload inside `labeler1:` share codes, and the local storage `"library"` envelope.

```ts
export interface ConfigurationFile {
  $schema?: string;             // "https://getlabeler.com/schemas/v1/config.schema.json"
  schemaVersion: 1;             // integer literal 1 (required)
  metadata?: {
    name?: string;
    description?: string;
    author?: string;
    /** ISO 8601 datetime with offset (z.iso.datetime({ offset: true }))
     *  OR ISO 8601 calendar date (z.iso.date()). */
    updatedAt?: string;
  };
  configurations: Configuration[];
}
```

### Envelope rules
- **`schemaVersion`** is an integer literal `1`. It is checked **before** Layer 1 Zod parsing:
  - `schemaVersion > 1` → reject immediately with: `"This file is from a newer Labeler. Update Labeler."`
  - Missing `schemaVersion` (or non-integer / `< 1`) → reject with a clear v1 format error (e.g. explaining that `schemaVersion: 1` is required).
- **Strict object:** Unknown keys on the envelope or `metadata` are rejected.
- **No `sync` block** inside the portable file. Sync provider settings (URL, branch, interval, credentials, ETag) live in local extension settings.
- **No legacy `labels` key or bare array** on full import. (Share-paste continues to accept a single bare `Configuration` object for chat/ticket convenience, handled explicitly outside the file envelope.)
- **`configurations` IDs** must be unique across the bundle (Layer 2 error).

### Local storage contract
- **Single source key `"library"`** in `chrome.storage.local` (and in the dev/Storybook `localStorage` fallback) stores:
  ```json
  { "schemaVersion": 1, "configurations": [] }
  ```
- Legacy dual-key storage (`"configurations"` and `"labeler_rules"`) is removed.
- **Derived key `"configurations_validated"`** bumps `VALIDATED_COPY_VERSION` to `2` (`{ version: 2, configurations: Configuration[] }`) and publishes from `SOURCE_KEYS = [LIBRARY_KEY]`.
- **Storage loader vs. writes:** The storage loader runs the version check + Layer 1 structural validation only, skipping invalid items per item so one corrupt entry or a future stricter Layer 2 rule never drops stored configurations. All write paths (editor save, full import, share paste) run Layer 1 + Layer 2.

---

## 2. Configuration (`Configuration`)

```ts
/** Non-blank string validated with z.string().regex(/\S/) */
export type NonBlankString = string;

export interface Configuration {
  id: NonBlankString;                 // unique within bundle (Layer 2)
  name: NonBlankString;               // human-readable label
  description?: string;               // optional note for teams / Share review
  enabled?: boolean;                  // default: true (in values.ts)
  triggers: [Trigger, ...Trigger[]];  // minItems: 1 (OR-evaluated)
  extractions?: Extraction[];         // default: []
  transformations?: Transformation[]; // default: []
  actions?: Action[];                 // default: []
}
```

Removed from `Configuration`: `isActive` (replaced by `enabled`), `rules`, `uiLabels`.

---

## 3. Stage 1 — Triggers (`z.discriminatedUnion("type", [...])`)

Merges the overlapping `domain` + `wildcard` + `matchType` combinations into two unambiguous variants:

```ts
export type Trigger =
  | {
      type: "host";
      /** Non-blank host[:port], IP literal, or wildcard glob (e.g. "*.example.com", "localhost:*"). */
      pattern: NonBlankString;
      /** When true, also matches subdomains of `pattern` (default: false). */
      includeSubdomains?: boolean;
    }
  | {
      type: "regex";
      /** Non-blank RE2 pattern (RE2-validated in Layer 2). */
      pattern: NonBlankString;
      /** Exact URL component tested against `pattern` (default: "url"). */
      target?: "url" | "host" | "path";
      /** Case-sensitive matching (default: false). */
      caseSensitive?: boolean;
    };
```

### Trigger rules
- **Host matching (`type: "host"`):**
  - Always case-insensitive (URL hostnames are lowercased by the URL parser; `caseSensitive` is removed from host triggers).
  - `*` globs are legal anywhere in `pattern` (e.g. `*.example.com`, `pr-*.preview.io`, `localhost:*`).
  - **Exact host `www.` equivalence:** When `pattern` has no `*` wildcard and `includeSubdomains` is false/omitted, `example.com` matches both `example.com` and `www.example.com` (and `www.example.com` matches `example.com`).
  - **`includeSubdomains: true`:** Matches the apex host and any subdomain (e.g. `pattern: "example.com", includeSubdomains: true` matches `example.com`, `a.example.com`, `a.b.example.com`).
  - **Layer 2 warning:** Warn when `pattern` starts with `*.` and `includeSubdomains` is `true` (redundant/ambiguous—prefer `pattern: "example.com", includeSubdomains: true` for apex + subdomains, or `pattern: "*.example.com"` for subdomains only).
- **Regex matching (`type: "regex"`):**
  - Explicit `target` selects the exact string tested: `"url"` = `href`, `"host"` = `hostname`, `"path"` = `pathname`. Default is `"url"`.
  - Intentionally replaces the legacy multi-string regex test (`href` / `pathname` / `hostname+pathname+search`). Patterns targeting only a path (e.g. `^/admin`) specify `target: "path"`.

---

## 4. Stage 2 — Extractions (`z.discriminatedUnion("type", [...])`)

### Shared primitives

```ts
/** Bare variable name, no `$` prefix: /^[a-zA-Z][a-zA-Z0-9_]*$/ */
export type VariableName = string;

/** Capture group selector: integer >= 0 (0 = full match, 1+ = numbered group)
 *  or named group matching /^[A-Za-z0-9_]+$/. */
export type CaptureGroup = number | string;

/** Optional RE2 regex extraction applied after reading (and after jsonPath if set). */
export interface RegexCapture {
  pattern: NonBlankString;      // RE2-validated in Layer 2
  group?: CaptureGroup;         // omitted = group 1 if groups exist, else full match
}

export interface ExtractionBase {
  id?: NonBlankString;          // optional stable ID (editor writes it as row key)
  targetVariable: VariableName; // unique per configuration (Layer 2 error on duplicates)
  defaultValue?: string;        // applied only when result is undefined (never for "")
  capture?: RegexCapture;       // supported uniformly across ALL extraction types
}
```

### Extraction variants

```ts
export type Extraction =
  | (ExtractionBase & {
      type: "domain";
      part: "tld" | "domain";
    })
  | (ExtractionBase & {
      type: "subdomain";
      /** 1-based right-to-left subdomain index (integer >= 1, default: 1). */
      index?: number;
    })
  | (ExtractionBase & {
      type: "url";
      part: "href" | "hostname" | "pathname" | "port" | "hash";
    })
  | (ExtractionBase & {
      type: "query";
      key: NonBlankString;      // replaces query_parameter + paramKey
    })
  | (ExtractionBase & {
      type: "cookie" | "local-storage" | "session-storage";
      key: NonBlankString;
      jsonPath?: NonBlankString;
    })
  | (ExtractionBase & {
      type: "meta";
      key: NonBlankString;
      attribute?: "name" | "property"; // default: "name"
      jsonPath?: NonBlankString;       // supports JSON-in-meta (e.g. AWS console session meta)
    });
```

### Extraction rules
- **Split `subdomain` variant:** Splitting `subdomain` from `domain` enforces `index` structurally in both Zod and JSON Schema, and removing `"hostname"` from `domain` leaves `{ type: "url", part: "hostname" }` as the single canonical hostname reader.
- **Unique `targetVariable`:** Two extractions in the same configuration may not write to the same `targetVariable` (Layer 2 error). To fall back across multiple sources, extract into distinct variables and combine them with the `coalesce` transformation.
- **`capture: { pattern, group }`** replaces the three flat fields `pattern`, `captureIndex`, and `captureName`, and is supported uniformly across **every** extraction type.
- **`path` merged into `url`:** `{ type: "url", part: "pathname" }` replaces `{ type: "path" }` (percent-decoded). `href` is explicitly part of the `url` contract.
- **Uniform `key` and kebab-case types:** Every keyed source uses `key` (no `paramKey`), `metaAttribute` becomes `attribute`, and storage types use `local-storage` / `session-storage`.
- **Static keys for key-scoped access:** `key` remains a plain string on `cookie`, `local-storage`, `session-storage`, and `meta`, preserving key-scoped reads and live-value watching.

---

## 5. Stage 3 — Transformations (`z.discriminatedUnion("operation", [...])`)

Retains all 13 existing operations and adds `coalesce` (#14). Duplicate `id` and duplicate regex flag checks move from Zod `.refine`/`.superRefine` into Layer 2 so JSON Schema and Layer 1 align 1:1.

```ts
export interface TransformationBase {
  id: NonBlankString;             // unique within configuration (Layer 2 error)
  sourceVariable: VariableName;
  targetVariable?: VariableName;  // omitted = update sourceVariable in place
}

export type Transformation =
  | (TransformationBase & { operation: "to-upper" | "to-lower" | "capitalize" | "trim" | "base64-decode" })
  | (TransformationBase & { operation: "url-decode"; plusAsSpace?: boolean })
  | (TransformationBase & {
      operation: "split-take";
      delimiter?: string;         // minLength: 1, default: "-"
      side?: "left" | "right";    // default: "left"
      count?: number;             // integer >= 1, default: 1
    })
  | (TransformationBase & {
      operation: "slice";
      start?: number;             // integer, default: 0
      end?: number;               // integer
    })
  | (TransformationBase & {
      operation: "truncate";
      length?: number;            // integer >= 1, default: 20
      suffix?: string;            // default: "..."
    })
  | (TransformationBase & {
      operation: "replace" | "replace-all";
      search: string;
      replacement?: string;       // default: ""
    })
  | (TransformationBase & {
      operation: "regex-replace";
      pattern: string;            // RE2-validated in Layer 2
      replacement?: string;       // default: ""
      flags?: string;             // /^[gimsu]*$/, default: "g"; duplicate flags rejected in Layer 2
    })
  | (TransformationBase & {
      operation: "lookup";
      map: Record<string, string>;
      default?: string;
      caseSensitive?: boolean;    // default: false
    })
  | (TransformationBase & {
      operation: "coalesce";
      /** Ordered list of fallback variables checked after `sourceVariable` (minItems: 1). */
      others: [VariableName, ...VariableName[]];
      /** When true, `""` is skipped like `undefined`. Default: false (`""` counts as a value). */
      skipEmpty?: boolean;
    });
```

### `coalesce` semantics
- Checks `[sourceVariable, ...others]` in order and outputs the first defined value (`!== undefined`).
- When `skipEmpty: true`, skips both `undefined` and `""`, outputting the first non-empty string.
- If none of the candidate variables satisfies the condition, the output is `undefined`.
- Default `skipEmpty` is `false` so empty strings (`""`) remain distinct from missing (`undefined`), matching Stage 2/3 optional semantics.

---

## 6. Stage 4 — Actions (`z.discriminatedUnion("type", [...])`)

### Shared primitives

```ts
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface ActionBase {
  id?: NonBlankString;          // optional stable ID (editor writes it as row key)
  enabled?: boolean;            // default: true (in values.ts)
  predicate?: string;           // optional boolean predicate; validated in Layer 2 (warning)
}

export interface TextActionProps {
  text: NonBlankString;         // supports {{$VAR}} interpolation (strictly declared variables)
  color?: string;               // CSS background color
  textColor?: string;           // CSS foreground color
  opacity?: number;             // 0..1, default: 1
  textFont?: string;            // CSS font-family, default: "sans-serif"
  textSize?: number;            // px (> 0)
}
```

### Action variants

```ts
export type Action =
  | (ActionBase & TextActionProps & {
      type: "banner";
      position?: "top" | "bottom";                     // default: "top"
      positionMode?: "push-content" | "fixed-overlay"; // top only (Layer 2 error on bottom), default: "push-content"
      height?: number;                                 // px (> 0); omitted = auto
    })
  | (ActionBase & TextActionProps & {
      type: "diagonal-banner";
      corner?: Corner;                  // default: "top-right"
      height?: number;                  // px (> 0), default: 32
      angle?: number;                   // degrees 0..90 (schema-bounded), default: 45
      distanceFromCorner?: number;      // px (>= 0), default: 48
    })
  | (ActionBase & TextActionProps & {
      type: "corner-badge";
      corner?: Corner;                  // default: "top-right"
    })
  | (ActionBase & {
      type: "page-border";
      color?: string;                   // default: "#dc2626"
      width?: number;                   // px (> 0), default: 4
      style?: "solid" | "dashed" | "double"; // default: "solid"
      opacity?: number;                 // 0..1, default: 1
      pulse?: boolean;                  // default: false
      pulseDuration?: number;           // seconds (> 0), default: 3
      flash?: boolean;                  // default: false
    })
  | (ActionBase & {
      type: "browser-tab";
      text: NonBlankString;             // supports {{$VAR}} interpolation
      mode?: "prefix" | "suffix" | "replace"; // default: "prefix"
      color?: string;                   // CSS color for favicon, theme-color, and tab group
      groupTab?: boolean;               // default: false
    });
```

### Action rules & notable behavior changes
- **One text field (`text`)** and **one font field (`textFont`)** across all text-bearing actions (`content` and `font` removed).
- **No dead aliases:** `border`, `badge`, `tab`, `ribbon`, `pushContent`, `bannerSize`, `top_banner`, `bottom_banner`, `cornerBadge`, `tabTitle`, and badge `position` are all removed.
- **Strict template interpolation:** Only `{{$NAME}}` referencing a declared variable (extraction `targetVariable` or transformation output `targetVariable ?? sourceVariable` in the same configuration) is interpolated. All implicit template reads (`{{hostname}}`, `{{path}}`, `?env=`, bare query names, `{{cookie.x}}`, `{{localStorage.x}}`) are removed from `interpolateString`.
- **Wired fields:** `banner.textSize` (default `14`) and `page-border.style` (default `"solid"`) are wired through `banner-resolver.ts` and `renderer.ts`.
- **Preserved / updated defaults:**
  - `corner-badge` keeps its green default color `"#2e7d32"`.
  - `browser-tab` default `mode` changes from `"replace"` to `"prefix"`.
  - `diagonal-banner.angle` is bounded `0..90` in the schema (out-of-range angles are rejected at validation time instead of clamped at render time).
- **Deferred:** Background page-data messaging for `browser-tab` groups (review item B3) is deferred to a separate PR; `browser-tab` stays one action. Templated CSS colors (M4) are deferred post-v1.0.

---

## 7. Centralized Defaults (`src/schema/values.ts`)

All defaults live in one Zod-free module imported by the engine, the side panel editor, and the content script:

```ts
export const SCHEMA_VERSION = 1 as const;
export const LIBRARY_STORAGE_KEY = "library" as const;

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
```

`values.ts` also exports `isEnabled(item: { enabled?: boolean }): boolean` (`item.enabled !== false`) and tuple constants for enums (`CORNERS`, `REGEX_TARGETS`, `DOMAIN_PARTS`, `URL_PARTS`, `META_ATTRIBUTES`, `BANNER_POSITIONS`, `BANNER_POSITION_MODES`, `BORDER_STYLES`, `TAB_MODES`).

---

## 8. Two-Layer Validation Architecture

To preserve the zero-Zod rule in content scripts (`src/content/bundle-imports.test.ts`), validation is split into two modules:

1. **`src/schema/validate.ts` (Zod-free):** Takes already-typed `Configuration` / `ConfigurationFile` objects and imports `compilePattern` and `validatePredicate` from `src/engine`.
2. **`src/schema/parse.ts` (Zod-using):** Orchestrates version check → migrations → Layer 1 Zod parse → Layer 2 semantic validation, and owns `findItems` / `validateItems` (moved out of `storage.ts`).

### Validation result types

```ts
export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  path: PropertyKey[];
  message: string;
  severity: ValidationSeverity;
}

export interface ValidationResult<T = void> {
  ok: boolean;                  // true when errors.length === 0
  value?: T;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}
```

### Execution order (`parse.ts`)
1. **Pre-parse version gate (raw JSON object):**
   - If `schemaVersion` is a number `> 1` → fail immediately with `"This file is from a newer Labeler. Update Labeler."`.
   - If `schemaVersion` is missing or not `1` → fail with a clear v1 envelope error.
2. **Migrations:** Identity for v1; future v1 → v2 transforms run here before Layer 1.
3. **Layer 1 (Structural Zod parse):** Pure `z.strictObject` / `z.discriminatedUnion` schemas aligned 1:1 with `schemas/v1/config.schema.json`.
4. **Layer 2 (Semantic validation in `validate.ts`):** Runs on parsed objects.

### Errors vs. Warnings Contract

"Declared variables" in a configuration means the set of all extraction `targetVariable` values plus all transformation output names (`targetVariable ?? sourceVariable`) in that configuration.

| Check | Severity | Import / Share | Side Panel Editor |
|---|---|---|---|
| `schemaVersion > 1` or missing/invalid `schemaVersion` | **Error** | Blocks | N/A |
| Layer 1 structural / strict unknown-key / range errors | **Error** | Blocks | Blocks save |
| Duplicate `configuration.id` across a bundle | **Error** | Blocks | Blocks save |
| Duplicate `transformation.id` within a configuration | **Error** | Blocks | Blocks save |
| Duplicate extraction `targetVariable` within a configuration | **Error** | Blocks | Blocks save |
| Invalid RE2 regex (`regex` trigger, extraction `capture.pattern`, `regex-replace`) or duplicate `regex-replace` flags | **Error** | Blocks | Blocks save |
| `banner.positionMode` set when `position === "bottom"` | **Error** | Blocks | Blocks save |
| Invalid or undeclared `{{...}}` template token in action `text` (any `{{...}}` that is not `{{$NAME}}` with a declared `NAME`) | **Error** | Blocks | Blocks save |
| Invalid or undeclared action `predicate` | **Warning** | **Allowed** (card shows `skipped-invalid` / `Never shows`) | **Blocks save** (user can fix in place) |
| Bare `$NAME` matching a declared variable outside `{{ }}` in action `text` | **Warning** | Allowed (shown as warning) | Allowed (shown as warning) |
| Host trigger whose `pattern` starts with `*.` and has `includeSubdomains: true` | **Warning** | Allowed (shown as warning) | Allowed (shown as warning) |
| Transformation referencing an undeclared `sourceVariable` | **Warning** | Allowed (shown as warning) | **Blocks save** (`specs/06-user-interface/spec.md` §1 Stage 3) |

### Storage loading resilience
- Storage loading (`storage.ts` and `validated-copy-publisher.ts`) runs the version gate + **Layer 1 only**, per item, logging and skipping corrupt items without dropping healthy configurations.
- Because the engine fails gracefully on invalid regexes and predicates at runtime, skipping Layer 2 during storage load guarantees that adding a stricter Layer 2 rule in a future minor release never silently drops a user's stored configurations.

---

## 9. Complete Example (Canonical v1 JSON)

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "schemaVersion": 1,
  "metadata": {
    "name": "Team Environment Rules",
    "updatedAt": "2026-12-12T20:00:00Z"
  },
  "configurations": [
    {
      "id": "prod-console-guard",
      "name": "Production Console Guard",
      "description": "High-visibility indicators for production cloud accounts",
      "triggers": [
        {
          "type": "host",
          "pattern": "prod.example.com",
          "includeSubdomains": true
        },
        {
          "type": "regex",
          "target": "path",
          "pattern": "^/admin/"
        }
      ],
      "extractions": [
        {
          "id": "ext-region",
          "type": "subdomain",
          "index": 1,
          "targetVariable": "REGION",
          "defaultValue": "global"
        },
        {
          "id": "ext-role",
          "type": "cookie",
          "key": "session_info",
          "jsonPath": "user.role",
          "capture": {
            "pattern": "^role_(?<role>[a-z]+)$",
            "group": "role"
          },
          "targetVariable": "ROLE"
        },
        {
          "id": "ext-session-email",
          "type": "session-storage",
          "key": "cf_login_email",
          "targetVariable": "SESSION_EMAIL"
        },
        {
          "id": "ext-local-email",
          "type": "local-storage",
          "key": "_zaraz_email",
          "targetVariable": "LOCAL_EMAIL"
        }
      ],
      "transformations": [
        {
          "id": "t-region-upper",
          "operation": "to-upper",
          "sourceVariable": "REGION"
        },
        {
          "id": "t-email",
          "operation": "coalesce",
          "sourceVariable": "SESSION_EMAIL",
          "others": ["LOCAL_EMAIL"],
          "targetVariable": "EMAIL"
        }
      ],
      "actions": [
        {
          "id": "act-banner",
          "type": "banner",
          "position": "top",
          "positionMode": "push-content",
          "text": "PROD · {{$REGION}} · {{$EMAIL}}",
          "color": "#dc2626",
          "textColor": "#ffffff",
          "height": 36,
          "textSize": 14
        },
        {
          "id": "act-border",
          "type": "page-border",
          "color": "#dc2626",
          "width": 4,
          "style": "dashed",
          "pulse": true,
          "pulseDuration": 2,
          "predicate": "$ROLE == 'admin'"
        },
        {
          "id": "act-tab",
          "type": "browser-tab",
          "mode": "prefix",
          "text": "[PROD] ",
          "color": "#dc2626",
          "groupTab": true
        }
      ]
    }
  ]
}
```
