# Configuration Schema v1 Redesign

**Status:** Finalized (pre-release)
**Date:** 2026-12-12
**Branch:** `feat/schema-v1-redesign`

Labeler has not yet shipped publicly. Because no external users have persisted data that must be migrated, this is the ideal moment to replace the organically evolved configuration schema with a clean, strict, self-consistent **v1** contract before `v1.0` and `getlabeler.com/schemas/v1/` go live.

---

## Documents in This Design

1. **[`README.md`](./README.md)** (this file) — Problem diagnosis, architectural boundaries, core principles, finalized decisions, and disposition of review items.
2. **[`01-target-schema.md`](./01-target-schema.md)** — Complete canonical v1 schema specification (Envelope, Storage, Configuration, Triggers, Extractions, Transformations, Actions, defaults, and 2-layer validation).
3. **[`02-migration-plan.md`](./02-migration-plan.md)** — Ordered implementation checklist (Specs first → Schema & Validation → Storage & E2E Seeds → Engine → Editor → Tests & Stories → Legacy Removal → Deferred PRs).
4. **[`03-review.md`](./03-review.md)** — Pre-implementation review findings (all blocking, should-fix, and minor items dispositioned in §4 below).

---

## 1. Diagnosis of the Current Schema

### Root cause: one Zod schema serves four conflicting roles
Previously `configurationSchema` (`src/schema/configuration.ts`) was simultaneously:
1. The lenient storage loader (`chrome.storage.local`)
2. The import and share-code validator (`config-transfer.ts`, `config-share.ts`)
3. The source for the published JSON Schema (`schemas/v1/config.schema.json`)
4. The internal TypeScript domain model for the engine and side panel

As a result, every legacy fallback leaked into the TypeScript types, the engine, and the published JSON Schema (~992 lines, including ~220 lines of legacy `rules` / `uiLabels` and MV3-incompatible `javascript` banner content).

### Concrete defects confirmed in the codebase
- **Broken extraction validation:** `extractionSchema = z.union([domainExtractionSchema, genericExtractionSchema])`. Because every property on `genericExtractionSchema` was optional, `{}` and malformed domain extractions fell through and passed validation. Typed `storageExtractionSchema`, `cookieExtractionSchema`, and `metaExtractionSchema` existed in `configuration.ts` but were never wired into `extractionSchema` (tests only).
- **Stage asymmetry:** `transformationSchema` was a strict `z.discriminatedUnion("operation", [...])` of `z.strictObject`, while Triggers, Extractions, and Actions were flat, non-strict bags of optional fields (`actionSchema` had 25 optional fields and 9 type values for 5 real actions, including dead `ribbon`).
- **Dual-writing and conflicting read precedence:**
  - `action-draft.ts` wrote both `text` and `content`, both `textFont` and `font`, and both `corner` and `position` on save—except on `diagonal_banner`, which wrote only `content`/`textFont`/`corner`.
  - `banner-resolver.ts` preferred `action.text || action.content`, while `action-draft.ts` preferred `act.content || act.text` for banners.
- **Legacy `Label` leaks & bypass:**
  - `configurationSchema` injected `triggers: []` onto legacy `Label` objects via `.default([])`, forcing the heuristic `isLegacyLabel()`.
  - `parseConfigItem()` in `storage.ts` fell back to `labelSchema` (where `name` had no non-blank check), letting `{ id: "x", name: "", rules: [], uiLabels: { banners: [] } }` bypass the non-empty name requirement.
- **Zod `.default()` and `.trim()` side effects:** Using `.default()` and `.trim()` in Zod mutated parsed objects (materializing `isActive: true`, empty arrays, and trimmed strings on parse), split `z.input` from `z.output`, and drifted from JSON Schema.
- **Inconsistent units & half-wired fields:**
  - Pixel lengths mixed `string | number` (`height`, `distanceFromCorner`) and `string`-only (`textSize`, `width`).
  - `action.style` was ignored on `page_border`; `action.textSize` was ignored on `banner`; `extraction.pattern` was ignored on `domain`, `path`, and `query_parameter`.
- **Import vs. editor validation drift:** Import did not check RE2 regex compilability, action template tokens, extraction `targetVariable` uniqueness/identifiers, whitespace-only `name`, or unknown keys (except on transformations).
- **Unchecked file version & unversioned storage:** `version: z.string().optional()` was never validated on import, and storage held bare arrays without a version marker.
- **Hidden template reads:** `interpolateString` fell back to implicit query parameters (`?env=`, bare query names), `{{hostname}}`, `{{path}}`, `{{cookie.x}}`, and `{{localStorage.x}}` without declared extractions.

---

## 2. Architectural Boundaries

Cleanly separate four concerns:

| Concern | Location | Owns |
|---|---|---|
| **Portable Configuration Bundle** | `src/schema/` → `schemas/v1/config.schema.json` | Export/import files, Git-tracked JSON, share codes (`labeler1:`), and the rule payload inside remote sync responses. |
| **Sync & Enterprise Policy Wrapper** | `src/sync/` & `labeler-server` | `versionHash`, `readOnly`, mandatory/locked flags, sync URL/provider/poll interval, auth tokens. **Never** inside portable rule JSON (prevents a shared file from overwriting sync settings or forging `locked: true`). |
| **Local Storage** | `chrome.storage.local` (and dev `localStorage`) | Single source key `"library"` storing `{ schemaVersion: 1, configurations: Configuration[] }` (drops dual-key `configurations` and `labeler_rules`) + derived `"configurations_validated"` cache (`VALIDATED_COPY_VERSION = 2`) for the zero-Zod content script. |
| **Resolved Render Model** | `src/engine/actions/` | Internal DOM render types (replaces `Banner` in `labeler-rules.ts`). Removed from `src/schema/`. |

---

## 3. Core Design Principles

1. **One canonical name per concept:** No aliases, no dual-writing, no fallback chains across engine/UI.
2. **Strict discriminated unions everywhere:** Triggers, Extractions, Transformations, and Actions are all `z.discriminatedUnion` of `z.strictObject` (`additionalProperties: false` in JSON Schema).
3. **Consistent casing:** `camelCase` for JSON property keys; `kebab-case` for all discriminator and enum values (`host`, `regex`, `local-storage`, `session-storage`, `page-border`, `corner-badge`, `diagonal-banner`, `browser-tab`, `to-upper`, `top-left`, `push-content`).
4. **Numeric units:** All px lengths (`height`, `width`, `textSize`, `distanceFromCorner`), angles (`0–90` deg), and durations (`pulseDuration` sec) are plain JSON numbers with schema bounds.
5. **Non-mutating schemas & centralized defaults:** No Zod `.default()` and no `.trim()` in schemas. Optional fields stay `.optional()` and non-blank strings use `z.string().regex(/\S/)` so parsing never mutates stored objects, `z.input === z.output`, and JSON Schema aligns 1:1 (`pattern: "\\S"`). All defaults live once in `src/schema/values.ts` (Zod-free, shared by engine, editor, and content script).
6. **Two-layer validation with zero-Zod content script isolation:**
   - **Pre-parse version gate (`src/schema/parse.ts`):** Reads raw `schemaVersion` BEFORE Layer 1 Zod parsing so `schemaVersion > 1` returns `"This file is from a newer Labeler. Update Labeler."` and a missing `schemaVersion` gives a clear v1 error.
   - **Layer 1 (Structural, `src/schema/configuration.ts` & `configuration-file.ts`):** Pure strict Zod schemas → 1:1 generated JSON Schema (`schemas/v1/config.schema.json`). No `.refine()`/`.superRefine()` rules that disappear in JSON Schema.
   - **Layer 2 (Semantic, `src/schema/validate.ts`, Zod-free):** Shared semantic checks returning `{ ok, errors, warnings }` with `ValidationIssue { path: PropertyKey[]; message: string; severity: "error" | "warning" }`. Used on all writes (editor, import, share); storage loading runs version check + Layer 1 only (per-item resilient skip) so future stricter Layer 2 rules never drop stored data.
7. **Post-release compatibility (starting at v1.0):** Once v1.0 ships, additive optional fields keep `schemaVersion: 1`; breaking changes increment `schemaVersion` with an explicit migration chain and the upgrade error for newer versions.

---

## 4. Finalized Decisions & Review Disposition

All open choices and `03-review.md` items are resolved as follows:

| Item | Decision |
|---|---|
| **Envelope (`S3`, `M1`)** | `schemaVersion: 1` (checked before Layer 1 Zod parse); `metadata.updatedAt` accepts ISO 8601 datetime with offset or ISO date (`z.iso.datetime({ offset: true })` \| `z.iso.date()`); no `sync`, no `labels` key or bare array on full import (share-paste still accepts a single bare `Configuration` object). |
| **Storage (`B4`)** | Single source key `"library"` storing `{ schemaVersion: 1, configurations: Configuration[] }` (also used by dev `localStorage` fallback). Derived key `"configurations_validated"` bumps `VALIDATED_COPY_VERSION` to `2` and reads from `SOURCE_KEYS = [LIBRARY_KEY]`. Legacy `"configurations"` and `"labeler_rules"` keys are dropped. |
| **Active flag (`README #3`)** | `"enabled"` (`boolean`, default `true` in `values.ts`) on both `Configuration` and `Action`, replacing `isActive` everywhere. |
| **Non-blank strings (`S4`)** | `z.string().regex(/\S/)` instead of `.trim().min(1)` so parse never mutates values and JSON Schema emits `pattern: "\\S"`. |
| **Triggers (`S1`, `S2`)** | Two variants: `host` (`pattern`, `includeSubdomains?: boolean`; merges `domain` + `wildcard`; `*` globs legal; no `caseSensitive`; `www.` equivalence for exact host matches; Layer 2 warns if `pattern` starts with `*.` and `includeSubdomains: true`) and `regex` (`pattern`, `target?: "url" \| "host" \| "path"` default `"url"`, `caseSensitive?: boolean` default `false`). |
| **Extractions (`B1`, `M2`, `M3`, `S6`)** | Split `domain` (`part: "tld" \| "domain"`) and `subdomain` (`index?: integer >= 1`, default `1`); `url` (`part: "href" \| "hostname" \| "pathname" \| "port" \| "hash"`, merging `path` and owning `hostname`); `query` (`key`); `cookie` / `local-storage` / `session-storage` (`key`, `jsonPath?`); `meta` (`key`, `attribute?: "name" \| "property"` default `"name"`, `jsonPath?`). Shared base: optional `id`, required unique `targetVariable` (Layer 2 error on duplicates), optional `defaultValue`, optional `capture: { pattern, group? }` uniformly across all types. |
| **Transformations (`B1`)** | Keep all 13 existing operations and add #14 `coalesce` (`sourceVariable`, `others: VariableName[]` min 1, `targetVariable?`, `skipEmpty?: boolean` default `false`). Move duplicate `id` and duplicate regex flag checks out of Zod `.refine`/`.superRefine` into Layer 2. |
| **Actions (`README #1–2`, `S5`, `S6`)** | Kebab-case types: `banner`, `diagonal-banner`, `corner-badge`, `page-border`, `browser-tab`. Shared base: optional `id`, optional `enabled`, optional `predicate`. Numeric px lengths, unified `text` and `textFont`, no aliases. Keep `corner-badge` default color `#2e7d32` (green); `browser-tab` default `mode` is `"prefix"`; `diagonal-banner.angle` bounded `0..90` in schema; wire `banner.textSize` and `page-border.style` to renderer. |
| **Templates & Predicates (`B2`, `B5`)** | Layer 2 **errors**: invalid/undeclared `{{...}}` template token in action `text` (and remove all implicit template reads from `interpolateString` in the same refactor). Layer 2 **warnings**: invalid/undeclared action `predicate` (import accepts and UI shows `skipped-invalid` / `Never shows`, while editor still blocks save on predicate warnings), bare `$NAME` matching a declared variable outside `{{ }}` in action `text`, host trigger starting with `*.` with `includeSubdomains: true`, undeclared transformation `sourceVariable`. |
| **Deferred (`B3`, `M4`, `M5`)** | **B3** (content script sending resolved tab action to background for page-data tab groups): deferred to a separate PR after schema v1; `browser-tab` stays a single action. **M4** (templated colors): deferred post-v1.0 (additive). **M5** (website schema copy & docs): separate workspace PR before website launch. |
