# Configuration Schema v1 Redesign Proposal

**Status:** Proposal (pre-release)
**Date:** 2026-12-10
**Branch:** `feat/schema-v1-redesign`

Labeler has not yet shipped publicly. Because no external users have persisted data that must be migrated, this is the ideal moment to replace the organically evolved configuration schema with a clean, strict, self-consistent **v1** contract before `v1.0` and `getlabeler.com/schemas/v1/` go live.

---

## Documents in This Proposal

1. **[`README.md`](./README.md)** (this file) — Problem diagnosis, architectural boundaries, core principles, and settled design decisions.
2. **[`01-target-schema.md`](./01-target-schema.md)** — Complete canonical v1 schema specification (Envelope, Configuration, Triggers, Extractions, Transformations, Actions, defaults, and 2-layer validation).
3. **[`02-migration-plan.md`](./02-migration-plan.md)** — Ordered 7-step implementation checklist (Specs first → Schema → Editor → Engine → Legacy removal → Tests → Website & Bug Closure).

---

## 1. Diagnosis of the Current Schema

### Root cause: one Zod schema serves four conflicting roles
Today `configurationSchema` (`src/schema/configuration.ts`) is simultaneously:
1. The lenient storage loader (`chrome.storage.local`)
2. The import and share-code validator (`config-transfer.ts`, `config-share.ts`)
3. The source for the published JSON Schema (`schemas/v1/config.schema.json`)
4. The internal TypeScript domain model for the engine and side panel

As a result, every legacy fallback leaks into the TypeScript types, the engine, and the published JSON Schema (~992 lines, including ~220 lines of legacy `rules` / `uiLabels` and MV3-incompatible `javascript` banner content).

### Concrete defects confirmed in the codebase
- **Broken extraction validation:** `extractionSchema = z.union([domainExtractionSchema, genericExtractionSchema])`. Because every property on `genericExtractionSchema` is optional, `{}` and malformed domain extractions fall through and pass validation. Typed `storageExtractionSchema`, `cookieExtractionSchema`, and `metaExtractionSchema` exist in `configuration.ts` but are never wired into `extractionSchema` (tests only).
- **Stage asymmetry:** `transformationSchema` is a strict `z.discriminatedUnion("operation", [...])` of `z.strictObject`, while Triggers, Extractions, and Actions are flat, non-strict bags of optional fields (`actionSchema` has 25 optional fields and 9 type values for 5 real actions, including dead `ribbon`).
- **Dual-writing and conflicting read precedence:**
  - `action-draft.ts` writes both `text` and `content`, both `textFont` and `font`, and both `corner` and `position` on save—except on `diagonal_banner`, which writes only `content`/`textFont`/`corner`.
  - `banner-resolver.ts:123` prefers `action.text || action.content`, while `action-draft.ts:138` prefers `act.content || act.text` for banners.
- **Legacy `Label` leaks & bypass:**
  - `configurationSchema` injects `triggers: []` onto legacy `Label` objects via `.default([])`, forcing the heuristic `isLegacyLabel()`.
  - `parseConfigItem()` in `storage.ts` falls back to `labelSchema` (where `name` has no `.min(1)`), letting `{ id: "x", name: "", rules: [], uiLabels: { banners: [] } }` bypass the non-empty name requirement.
- **Zod `.default()` side effects:** Using `.default()` in `configurationSchema` mutates parsed objects (materializing `isActive: true` and empty arrays on read-modify-write) and splits `z.input` from `z.output`.
- **Inconsistent units & half-wired fields:**
  - Pixel lengths mix `string | number` (`height`, `distanceFromCorner`) and `string`-only (`textSize`, `width`).
  - `action.style` is ignored on `page_border`; `action.textSize` is ignored on `banner`; `extraction.pattern` is ignored on `domain`, `path`, and `query_parameter`.
- **Import vs. editor validation drift:** Import does not check RE2 regex compilability, action predicate syntax/declared variables, extraction `targetVariable` identifiers, whitespace-only `name`, or unknown keys (except on transformations).
- **Unchecked file version:** `version: z.string().optional()` is never validated on import, so a future breaking file format would silently parse and drop unknown fields instead of prompting the user to update Labeler.

---

## 2. Architectural Boundaries

Cleanly separate four concerns that are currently mixed together:

| Concern | Location | Owns |
|---|---|---|
| **Portable Configuration Bundle** | `src/schema/` → `schemas/v1/config.schema.json` | Export/import files, Git-tracked JSON, share codes (`labeler1:`), and the rule payload inside remote sync responses. |
| **Sync & Enterprise Policy Wrapper** | `src/sync/` & `labeler-server` | `versionHash`, `readOnly`, mandatory/locked flags, sync URL/provider/poll interval, auth tokens. **Never** inside portable rule JSON (prevents a shared file from overwriting sync settings or forging `locked: true`). |
| **Local Storage** | `chrome.storage.local` | Single source key `configurations` (drop `labeler_rules` dual-key storage) + derived `configurations_validated` cache for the zero-Zod content script. |
| **Resolved Render Model** | `src/engine/actions/` | Internal DOM render types (currently `Banner` in `labeler-rules.ts`). Removed from `src/schema/`. |

---

## 3. Core Design Principles

1. **One canonical name per concept:** No aliases, no dual-writing, no fallback chains across engine/UI.
2. **Strict discriminated unions everywhere:** Triggers, Extractions, Transformations, and Actions are all `z.discriminatedUnion` of `z.strictObject` (`additionalProperties: false` in JSON Schema).
3. **Consistent casing:** `camelCase` for JSON property keys; `kebab-case` for all discriminator and enum values (`page-border`, `corner-badge`, `diagonal-banner`, `local-storage`, `session-storage`, `to-upper`, `top-left`, `push-content`).
4. **Numeric units:** All px lengths (`height`, `width`, `textSize`, `distanceFromCorner`), angles (`0–90` deg), and durations (`pulseDuration` sec) are plain JSON numbers with schema bounds.
5. **No Zod `.default()` in schemas:** Optional fields stay `.optional()` so parsing never mutates stored objects and input/output types stay identical. All defaults live once in `src/schema/values.ts` (Zod-free, shared by engine, editor, and content script).
6. **Two-layer validation:**
   - **Layer 1 (Structural):** Strict Zod schemas → 1:1 generated JSON Schema (`schemas/v1/config.schema.json`).
   - **Layer 2 (Semantic):** Shared `validateConfiguration` / `validateBundle` checking `schemaVersion`, unique IDs, RE2 regex compilation, and predicate syntax/declared variables across editor, import, share paste, and CI.
7. **Post-release compatibility (starting at v1.0):** Once v1.0 ships, additive optional fields keep `schemaVersion: 1`; breaking changes increment `schemaVersion` with an explicit migration chain and a clear "Update Labeler" error for newer versions.

---

## 4. Settled Decisions & Open Choices

### Settled
- **Enum/discriminator casing:** `kebab-case` everywhere.
- **Trigger cardinality:** `triggers` requires `minItems: 1` (matches `specs/spec.md` `1:m` requirement).
- **Regex trigger target:** Explicit `target?: "url" | "host" | "path"` (default `"url"`). Note: this intentionally replaces the current multi-target match (`href` / `pathname` / `hostname+pathname+search`) and must be updated in `specs/01-trigger/`.
- **URL & Path extractions merged:** `path` becomes `{ type: "url", part: "pathname" }`, and `href` is explicitly documented in `specs/02-extract/url/spec.md`.
- **Defaults:** Removed from Zod schemas; centralized in `src/schema/values.ts` (optional `.meta({ default })` for JSON Schema docs only).
- **IDs:** Required on `Configuration` and `Transformation` (used by storage identity, management cards, step debugger, and existing `transformation-row-<id>` test IDs). Not required in portable JSON for `Trigger`, `Extraction`, or `Action`—the UI uses ephemeral client keys for `ReorderableList` rows.

### Small Choices to Confirm Before Step 1
1. **Tab action discriminator:** `"browser-tab"` (matches the UI header `"Browser Tab"` and reflects that it controls title, favicon color, `theme-color`, and native tab groups) vs. `"tab-title"` (matches existing `glossary.md` with minimal rename churn).
2. **Tab action default `mode`:** `"prefix"` (preserves page title; matches most docs/recipes) vs. `"replace"` (matches current code in `action-draft.ts:92` and `pipeline-evaluator.ts:216`).
3. **Active flag name:** `"enabled"` (matches UI terminology and eliminates `glossary.md` §1's awkward rule against calling `isActive` "active") vs. keeping `"isActive"`.
4. **Domain/subdomain extraction shape:** Single `type: "domain"` with `part: "hostname" | "tld" | "domain" | "subdomain"` + optional `index` (semantic validator rejects `index` unless `part === "subdomain"`), vs. splitting `type: "domain"` (`hostname | tld | domain`) and `type: "subdomain"` (`index?: number`) so `z.discriminatedUnion("type", [...])` enforces it structurally in JSON Schema too.
