# Target Configuration Schema (v1)

This document specifies the proposed canonical **v1** schema for Labeler. All object types use `z.strictObject` (`additionalProperties: false` in JSON Schema), optional fields omit Zod `.default()` (defaults live in `src/schema/values.ts`), and all discriminators/enums use `kebab-case`.

---

## 1. File Envelope (`ConfigurationFile`)

Used for Import/Export files (`labeler-config.json`), Git-tracked files, single-config Share exports, and the payload inside `labeler1:` share codes.

```ts
export interface ConfigurationFile {
  $schema?: string;             // "https://getlabeler.com/schemas/v1/config.schema.json"
  schemaVersion: 1;             // integer major version (required)
  metadata?: {
    name?: string;
    description?: string;
    author?: string;
    updatedAt?: string;         // ISO 8601 date-time (z.iso.datetime())
  };
  configurations: Configuration[];
}
```

### Envelope rules
- **`schemaVersion`** is an integer literal `1`. On import or share paste, if `schemaVersion > 1`, reject immediately with: *"This file requires a newer version of Labeler."*
- **No `sync` block** inside the portable file. Sync provider configuration (URL, branch, interval, credentials, ETag) belongs in local extension settings.
- **No legacy `labels` key or bare array** on import. (Share-paste may continue to accept a single bare `Configuration` object for chat/ticket convenience, checked explicitly outside the file envelope.)
- **`configurations` IDs** must be unique across the file (enforced in Layer 2 semantic validation).

---

## 2. Configuration (`Configuration`)

```ts
export interface Configuration {
  id: string;                   // non-empty after trim, unique in bundle
  name: string;                 // non-empty after trim
  description?: string;         // optional human-readable note for teams / Share review
  enabled?: boolean;            // default: true (in values.ts)
  triggers: [Trigger, ...Trigger[]]; // minItems: 1 (OR-evaluated)
  extractions?: Extraction[];        // default: []
  transformations?: Transformation[]; // default: []
  actions?: Action[];                // default: []
}
```

Removed from `Configuration`: `isActive` (if adopting `enabled`), `rules`, `uiLabels`.

---

## 3. Stage 1 — Triggers (`z.discriminatedUnion("type", [...])`)

Replaces the overlapping `type` × `matchType` × implicit `*` wildcard rules with three unambiguous variants:

```ts
export type Trigger =
  | {
      type: "domain";
      pattern: string;                  // non-empty host[:port] or IP literal (no wildcards)
      match?: "exact" | "subdomain";    // default: "exact" (bare & www.); "subdomain" = apex + subdomains
      caseSensitive?: boolean;          // default: false
    }
  | {
      type: "wildcard";
      pattern: string;                  // non-empty host pattern, e.g. "*.example.com", "localhost:*"
      includeApex?: boolean;            // default: false (`*.example.com` also matches `example.com`)
      caseSensitive?: boolean;          // default: false
    }
  | {
      type: "regex";
      pattern: string;                  // non-empty RE2 pattern
      target?: "url" | "host" | "path"; // default: "url" (full href)
      caseSensitive?: boolean;          // default: false
    };
```

### Notable behavior change (intentional)
- Today `type: "regex"` tests three strings (`href`, `pathname`, and `hostname+pathname+search`) and matches if any succeeds.
- In v1, `target` selects the exact string tested (`"url"` = `href`, `"host"` = `hostname`, `"path"` = `pathname`). Patterns targeting only a pathname (e.g. `^/admin`) must specify `target: "path"`.
- Replaces `{ type: "domain", matchType: "regex" }` with `{ type: "regex", target: "host", pattern }`.
- Removes implicit `*` wildcard detection inside `type: "domain"`.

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
  pattern: string;              // non-empty after trim; RE2-validated in Layer 2
  group?: CaptureGroup;         // omitted = group 1 if groups exist, else full match
}

export interface ExtractionBase {
  targetVariable: VariableName;
  defaultValue?: string;        // applied only when result is undefined (never for "")
  capture?: RegexCapture;       // supported uniformly across ALL extraction types
}
```

### Extraction variants

```ts
export type Extraction =
  | (ExtractionBase & {
      type: "domain";
      part: "hostname" | "tld" | "domain" | "subdomain";
      /** 1-based right-to-left subdomain index (only valid when part === "subdomain", default: 1). */
      index?: number;           // integer >= 1
    })
  | (ExtractionBase & {
      type: "url";
      part: "href" | "hostname" | "pathname" | "port" | "hash";
    })
  | (ExtractionBase & {
      type: "query";
      key: string;              // non-empty after trim (replaces paramKey)
    })
  | (ExtractionBase & {
      type: "cookie" | "local-storage" | "session-storage";
      key: string;              // non-empty after trim
      jsonPath?: string;        // non-empty dot/bracket path
    })
  | (ExtractionBase & {
      type: "meta";
      key: string;              // non-empty after trim
      attribute?: "name" | "property"; // default: "name"
      jsonPath?: string;        // optional: supports JSON-in-meta (e.g. AWS console session meta)
    });
```

### Notes
- **Zod `discriminatedUnion` compatibility:** Using a single `type: "domain"` variant keeps all extraction variants in one flat `z.discriminatedUnion("type", [...])`. Layer 2 semantic validation rejects `index` when `part !== "subdomain"`. *(Alternative: split `type: "subdomain"` into its own variant with `{ type: "subdomain", index?: number }` so `index` is structurally invalid on non-subdomains in JSON Schema as well.)*
- **`capture: { pattern, group }`** replaces the three flat fields `pattern`, `captureIndex`, and `captureName`:
  - Makes it structurally impossible to specify a capture group without a pattern.
  - Makes it structurally impossible to specify both an index and a name simultaneously.
- **`path` merged into `url`:** `{ type: "url", part: "pathname" }` replaces `{ type: "path" }` (both percent-decode `pathname`). `href` is explicitly part of the `url` contract.
- **Uniform `key` and `capture`:** Every keyed source uses `key` (no `paramKey`), and every extraction type runs `applyPatternCapture` when `capture` is present.
- **Static keys for key-scoped access:** `key` remains a plain string on `cookie`, `local-storage`, `session-storage`, and `meta`, preserving key-scoped reads and live-value watching.

---

## 5. Stage 3 — Transformations (`z.discriminatedUnion("operation", [...])`)

Retains the existing strict discriminated union structure (already the cleanest part of the schema):

```ts
export interface TransformationBase {
  id: string;                   // non-empty, unique within configuration
  sourceVariable: VariableName;
  targetVariable?: VariableName; // omitted = update sourceVariable in place
}

export type Transformation =
  | (TransformationBase & { operation: "to-upper" | "to-lower" | "capitalize" | "trim" | "base64-decode" })
  | (TransformationBase & { operation: "url-decode"; plusAsSpace?: boolean })
  | (TransformationBase & {
      operation: "split-take";
      delimiter?: string;       // minLength: 1, default: "-"
      side?: "left" | "right";  // default: "left"
      count?: number;           // integer >= 1, default: 1
    })
  | (TransformationBase & {
      operation: "slice";
      start?: number;           // integer, default: 0
      end?: number;             // integer
    })
  | (TransformationBase & {
      operation: "truncate";
      length?: number;          // integer >= 1, default: 20
      suffix?: string;          // default: "..."
    })
  | (TransformationBase & {
      operation: "replace" | "replace-all";
      search: string;
      replacement?: string;     // default: ""
    })
  | (TransformationBase & {
      operation: "regex-replace";
      pattern: string;          // RE2-validated in Layer 2
      replacement?: string;     // default: ""
      flags?: string;           // /^[gimsu]*$/, default: "g"; duplicate flags rejected in Layer 2
    })
  | (TransformationBase & {
      operation: "lookup";
      map: Record<string, string>;
      default?: string;
      caseSensitive?: boolean;  // default: false
    });
```

---

## 6. Stage 4 — Actions (`z.discriminatedUnion("type", [...])`)

### Shared primitives

```ts
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface ActionBase {
  enabled?: boolean;            // default: true (in values.ts)
  predicate?: string;           // optional boolean predicate; validated in Layer 2
}

export interface TextActionProps {
  text: string;                 // non-empty after trim; supports {{$VAR}} interpolation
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
      positionMode?: "push-content" | "fixed-overlay"; // top only, default: "push-content"
      height?: number;                                 // px (> 0); omitted = auto
    })
  | (ActionBase & TextActionProps & {
      type: "diagonal-banner";
      corner?: Corner;                  // default: "top-right"
      height?: number;                  // px (> 0), default: 32
      angle?: number;                   // degrees 0..90, default: 45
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
      type: "browser-tab";              // or "tab-title" (confirm before Step 1)
      text: string;                     // non-empty after trim; supports {{$VAR}}
      mode?: "prefix" | "suffix" | "replace"; // default: "prefix" (confirm before Step 1)
      color?: string;                   // CSS color for favicon, theme-color, and tab group
      groupTab?: boolean;               // default: false
    });
```

### Notes
- **One text field (`text`)** across all text-bearing actions (`content` removed).
- **One font field (`textFont`)** across all text-bearing actions (`font` removed).
- **No dead aliases:** `border`, `badge`, `tab`, `ribbon`, `pushContent`, and badge `position` are all removed.
- **Wire up every field in the engine:** `banner.textSize` and `page-border.style` are implemented in `banner-resolver.ts` and `renderer.ts` so no schema field is silently ignored.
- **Layer 2 check:** Reject `positionMode` when `type === "banner"` and `position === "bottom"`.

---

## 7. Centralized Defaults (`src/schema/values.ts`)

All defaults live in one Zod-free module imported by the engine, the side panel editor, and the content script:

```ts
export const SCHEMA_VERSION = 1 as const;

export const TRIGGER_DEFAULTS = {
  domainMatch: "exact",
  caseSensitive: false,
  includeApex: false,
  regexTarget: "url",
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
    color: "#dc2626",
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

---

## 8. Two-Layer Validation Architecture

### Layer 1 — Structural Schema (Zod → JSON Schema)
- Pure `z.strictObject` and `z.discriminatedUnion` definitions in `src/schema/`.
- Avoids `.refine()` rules that silently disappear in `z.toJSONSchema()`, keeping Zod and `schemas/v1/config.schema.json` in 1:1 alignment.

### Layer 2 — Semantic Validator (`src/schema/validate.ts`)
Shared by the side panel editor, file import (`config-transfer.ts`), share-code paste (`config-share.ts`), and CI tests:

```ts
export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult<T> {
  ok: boolean;
  value?: T;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}
```

Checks performed in Layer 2:
1. **Envelope version:** `schemaVersion === 1` (specific upgrade message when `> 1`).
2. **Uniqueness:** Unique `configuration.id` across a bundle; unique `transformation.id` within a configuration.
3. **RE2 regex compilation (`compilePattern`):**
   - `trigger` where `type === "regex"`
   - `extraction.capture.pattern` on any extraction
   - `transformation` where `operation === "regex-replace"` (including duplicate flag check)
4. **Cross-field rules:**
   - `extraction.index` only allowed when `type === "domain"` and `part === "subdomain"`.
   - `banner.positionMode` only allowed when `position !== "bottom"`.
5. **Action predicates (`validatePredicate`):** Syntax check + every referenced variable is declared by an extraction or transformation output.
6. **Non-blocking warnings (optional):**
   - Bare `$VAR` in action `text` that matches a declared variable outside `{{ }}` (catches accidental `$ENV` instead of `{{$ENV}}`).
   - Transformation referencing an undeclared `sourceVariable`.

### Storage resilience (post-v1.0)
- Import and share paste run strict Layer 1 + Layer 2 validation (all-or-nothing).
- Storage loading (`storage.ts`) validates per item, logging and skipping corrupt items without dropping healthy configurations.

---

## 9. Complete Example (Canonical v1 JSON)

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "schemaVersion": 1,
  "metadata": {
    "name": "Team Environment Rules",
    "updatedAt": "2026-12-10T20:00:00Z"
  },
  "configurations": [
    {
      "id": "prod-console-guard",
      "name": "Production Console Guard",
      "description": "High-visibility indicators for production cloud accounts",
      "triggers": [
        {
          "type": "wildcard",
          "pattern": "*.prod.example.com",
          "includeApex": true
        },
        {
          "type": "regex",
          "target": "path",
          "pattern": "^/admin/"
        }
      ],
      "extractions": [
        {
          "type": "domain",
          "part": "subdomain",
          "index": 1,
          "targetVariable": "REGION",
          "defaultValue": "global"
        },
        {
          "type": "cookie",
          "key": "session_info",
          "jsonPath": "user.role",
          "capture": {
            "pattern": "^role_(?<role>[a-z]+)$",
            "group": "role"
          },
          "targetVariable": "ROLE"
        }
      ],
      "transformations": [
        {
          "id": "t-region-upper",
          "operation": "to-upper",
          "sourceVariable": "REGION"
        }
      ],
      "actions": [
        {
          "type": "banner",
          "position": "top",
          "positionMode": "push-content",
          "text": "PROD · {{$REGION}}",
          "color": "#dc2626",
          "textColor": "#ffffff",
          "height": 36,
          "textSize": 14
        },
        {
          "type": "page-border",
          "color": "#dc2626",
          "width": 4,
          "style": "dashed",
          "pulse": true,
          "pulseDuration": 2,
          "predicate": "$ROLE == 'admin'"
        },
        {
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
