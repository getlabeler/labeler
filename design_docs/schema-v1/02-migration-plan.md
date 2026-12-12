# Schema v1 Implementation Plan

Follows `CLAUDE.md` rules (**Specs first**, **Schema first**, `bun test` / `bun run build` / `bun run test:e2e`). All design decisions and `03-review.md` items are finalized in [`README.md`](./README.md) and [`01-target-schema.md`](./01-target-schema.md).

---

## Step 1: Specs, `glossary.md`, and `CLAUDE.md`

Update the source-of-truth documents first so no implementation step re-introduces legacy shapes.

- **`CLAUDE.md`**
  - Update **Mental model**:
    - Pre-release v1 schema (no legacy compatibility); additive backwards compatibility starts at public v1.0 release.
    - Single storage source key `"library"` (`{ schemaVersion: 1, configurations }`) + derived `"configurations_validated"` (`VALIDATED_COPY_VERSION = 2`), replacing dual-key `configurations` + `labeler_rules`.
    - Zero-Zod content script rule: never import `src/schema/configuration.ts`, `src/schema/configuration-file.ts`, `src/schema/parse.ts`, or `src/services/storage.ts` from `src/content/`.
  - Update **Code map** for `src/schema/` (`values.ts`, `configuration.ts`, `configuration-file.ts`, `validate.ts`, `parse.ts`; remove `labeler-rules.ts`).
- **`glossary.md`**
  - Update trigger terms (`host`, `regex`), extraction source names (`domain`, `subdomain`, `url`, `query`, `cookie`, `local-storage`, `session-storage`, `meta`), transformation operations (add `coalesce`), and action type names (`page-border`, `banner`, `corner-badge`, `diagonal-banner`, `browser-tab`).
  - Update `Enabled / Disabled` entry from `isActive` → `enabled` (removing the old rule against calling it "enabled" vs `isActive`).
  - Replace **Dual-Key Storage Contract** (§4) with **Single-Key Library Storage (`"library"`)** + `"configurations_validated"`.
- **Specs (`specs/`)**
  - `specs/README.md` & `specs/spec.md`: canonical v1 JSON, `schemaVersion: 1`, `enabled`, remove `labels` fallback.
  - `specs/01-trigger/**`: `host` (`pattern`, `includeSubdomains`, exact `www.` equivalence, no `caseSensitive`) and `regex` (`target: "url" | "host" | "path"` default `"url"`, `caseSensitive` default `false`); remove `domain`/`wildcard`/`matchType`/`includeApex`/legacy `match` and singular `trigger`.
  - `specs/02-extract/**`: split `domain` (`part: "tld" | "domain"`) and `subdomain` (`index?: integer >= 1`), `url` (`part: "href" | "hostname" | "pathname" | "port" | "hash"`, merging `path`), `query` (`key`), `cookie` / `local-storage` / `session-storage` (`key`, `jsonPath?`), `meta` (`key`, `attribute?`, `jsonPath?`), universal `capture: { pattern, group }`, optional `id`, unique `targetVariable` per configuration; remove `source`, `paramKey`, `metaAttribute`, `SUBDOMAIN_1..N`, legacy rules/template scanning.
  - `specs/03-transform/spec.md` & `fallbacks/spec.md`: document `coalesce` (#14, `others`, `skipEmpty?: boolean` default `false`).
  - `specs/04-action/**`: kebab-case types (`banner`, `diagonal-banner`, `corner-badge`, `page-border`, `browser-tab`), optional `id`, `enabled`, unified `text` and `textFont`, numeric px lengths, `{{$VAR}}` only (no bare `$VAR` or implicit template reads), `browser-tab` default `mode: "prefix"`, `corner-badge` default `#2e7d32`, `diagonal-banner.angle` bounded `0..90` (remove out-of-range clamping scenario), `banner.textSize` default `14`, `page-border.style` default `"solid"`, remove all legacy aliases.
  - `specs/05-configuration/**`: `schemaVersion: 1`, `metadata.updatedAt` (ISO datetime with offset or ISO date), remove `sync` from portable envelope, single storage key `"library"`, `"configurations_validated"` version `2`, two-layer validation (error vs warning table), strict unknown-key rejection, remove `labels` and bare-array full import (keep single bare `Configuration` on share-paste).
  - `specs/06-user-interface/**`: align JSON examples, `enabled`, kebab-case action/extraction types, `"library"` storage key, and predicate-warning import behavior.

---

## Step 2: `src/schema/` & Published JSON Schema

- **`src/schema/values.ts`** (Zod-free, imported by engine, editor, and content script)
  - Export `SCHEMA_VERSION = 1`, `LIBRARY_STORAGE_KEY = "library"`, `isEnabled()`, enum tuples, and `TRIGGER_DEFAULTS`, `EXTRACTION_DEFAULTS`, `TRANSFORMATION_DEFAULTS` (including `coalesce`), `ACTION_DEFAULTS` (`corner-badge.color = "#2e7d32"`, `browser-tab.mode = "prefix"`, `banner.textSize = 14`, `page-border.style = "solid"`).
  - Delete `DOMAIN_SOURCE_VARIABLES` and `normaliseDomainSourceVariable`.
- **`src/schema/configuration.ts`**
  - Strict `z.discriminatedUnion` of `z.strictObject` for `triggerSchema`, `extractionSchema`, `transformationSchema` (14 ops incl. `coalesce`), and `actionSchema` (5 kebab-case types).
  - Zero `.default()` calls and zero `.trim()` calls; use `z.string().regex(/\S/)` for non-blank strings (`id`, `name`, `pattern`, `key`, `jsonPath`, `text`).
  - Move `regexFlagsSchema.refine` and `transformationsSchema.superRefine` out of Zod into Layer 2.
  - Delete `genericExtractionSchema` and unused standalone `storageExtractionSchema` / `cookieExtractionSchema` / `metaExtractionSchema`.
- **`src/schema/configuration-file.ts`**
  - Strict `configurationFileSchema` with `$schema?`, `schemaVersion: z.literal(1)`, `metadata?` (`updatedAt`: `z.union([z.iso.datetime({ offset: true }), z.iso.date()])`), and `configurations`.
- **`src/schema/validate.ts`** (new, Zod-free — Layer 2 semantic validator)
  - Imports `compilePattern` and `validatePredicate` from `src/engine`.
  - Exports `ValidationIssue` (`{ path: PropertyKey[]; message: string; severity: "error" | "warning" }`), `validateConfiguration(config)`, `validateConfigurationFile(file)`.
  - Enforces the full Error vs. Warning table in [`01-target-schema.md` §8](./01-target-schema.md#errors-vs-warnings-contract).
- **`src/schema/parse.ts`** (new, Zod-using)
  - Pre-parse `schemaVersion` gate (`> 1` → `"This file is from a newer Labeler. Update Labeler."`; missing/invalid → clear v1 error) → migration hook → Layer 1 Zod parse → Layer 2 semantic validation.
  - Hosts `findItems` and `validateItems` (moved from `storage.ts` so `config-transfer.ts` and `config-share.ts` depend on `parse.ts`, not `storage.ts`).
- **Bundle isolation:** Add `parse.ts` and `configuration.ts` (and `configuration-file.ts`) to `FORBIDDEN_FILES` in `src/content/bundle-imports.test.ts`.
- **Regenerate `schemas/v1/config.schema.json`** via `bun run schema` and update `src/schema/json-schema.test.ts`.

---

## Step 3: Storage, Validated Copy & E2E Seed Fixture

Do this right after Step 2 so every E2E failure surfaces schema errors immediately instead of timing out silently.

- **`src/services/validated-copy.ts` & `validated-copy-publisher.ts`**
  - Bump `VALIDATED_COPY_VERSION` to `2`.
  - Set `SOURCE_KEYS = [LIBRARY_STORAGE_KEY]` (`["library"]`).
  - Publish using version gate + Layer 1 per-item validation only (never Layer 2).
- **`src/services/storage.ts`**
  - Read and write only `LIBRARY_STORAGE_KEY` (`"library"`) storing `{ schemaVersion: 1, configurations }` in both `chrome.storage.local` and dev `localStorage`.
  - Remove legacy `"configurations"` and `"labeler_rules"` dual-key code, `labelSchema` fallback, and backward-compatibility exports (`getLabels`, `saveLabels`, `addLabel`, `updateLabel`, `deleteLabel`, legacy `exportConfig`/`importConfig`).
  - Optionally remove legacy `"configurations"` and `"labeler_rules"` keys once on install/update.
- **`src/services/config-transfer.ts` & `config-share.ts`**
  - Route through `src/schema/parse.ts` (Layer 1 + Layer 2; block on errors only, allow warnings such as invalid predicates).
  - Rename `isActive` parameter on `appendSharedConfiguration` to `enabled`.
  - Remove `withoutLegacyEnabled()` and legacy `labels` / bare-array handling on full import (keep single bare `Configuration` acceptance in share paste).
- **`tests/e2e/fixtures/extension.ts` & `tests/e2e/fixtures/configs.ts`**
  - Write `{ schemaVersion: 1, configurations }` under exported `LIBRARY_STORAGE_KEY` in both Chromium and Firefox RDP branches (inject constant into Firefox string, never hardcode).
  - Validate seeds with `parse.ts` in Playwright before writing and assert seeded IDs match the published validated copy after publish.
  - Add typed seed builders in `tests/e2e/fixtures/configs.ts`.

---

## Step 4: Engine Readers & Render Model

- **Move render model out of `src/schema/`:**
  - Create `src/engine/actions/resolved-indicator.ts` for internal resolved render types (replacing `Banner` from `src/schema/labeler-rules.ts`).
- **Triggers (`src/engine/triggers/trigger-evaluator.ts`)**
  - Switch on `trigger.type` (`"host" | "regex"`).
  - Implement exact `www.` equivalence, `*` glob matching, and `includeSubdomains` on `"host"` (always case-insensitive).
  - Implement explicit `target: "url" | "host" | "path"` and `caseSensitive` on `"regex"` using `TRIGGER_DEFAULTS`.
- **Extractions (`src/engine/extractions/`)**
  - Split `domain` (`tld | domain`) and `subdomain` (`index`, default `1`) in `domain-extractor.ts`.
  - Update `extraction-evaluator.ts` for `url` (`href | hostname | pathname | port | hash`), `query` (`key`), `cookie`, `local-storage`, `session-storage`, `meta` (`key`, `attribute`, `jsonPath`).
  - Run `applyPatternCapture` uniformly on every extraction type using `ext.capture` (`{ pattern, group }`).
- **Transformations (`src/engine/transformations/`)**
  - Implement `coalesce` (`sourceVariable`, `others`, `skipEmpty`, default `false`).
- **Actions (`src/engine/actions/banner-resolver.ts`, `diagonal-banner.ts`, `src/content/renderer.ts`)**
  - Read defaults from `ACTION_DEFAULTS` and check `isEnabled(action)`.
  - Remove `action.content`, `action.font`, `action.pushContent`, badge `position`, `parsePxLength`, and all legacy type branches (`border`/`badge`/`tab`/`ribbon`/`top_banner`/`bottom_banner`).
  - Wire `banner.textSize` and `page-border.style` (`el.style.borderStyle`) through to `renderer.ts`.
  - **Remove all implicit template reads** (`{{hostname}}`, `{{path}}`, `?env=`, bare query names, `{{cookie.x}}`, `{{localStorage.x}}`) from `interpolateString` — interpolate strictly `{{$NAME}}` from declared variables.
- **Pipeline & Watched Keys (`src/engine/pipeline/`)**
  - Replace `isActive` with `isEnabled(config)` / `isEnabled(action)`.
  - Simplify `watched-keys.ts` to read `extraction.key` on `cookie`, `local-storage`, `session-storage`, and `meta` (no legacy `rules` or `uiLabels` scanning).

---

## Step 5: Editor Drafts & Side Panel UI

- **`src/components/organisms/action-draft.ts`**
  - Initialize defaults from `ACTION_DEFAULTS` in `src/schema/values.ts`.
  - Write canonical kebab-case action types, optional `id`, `enabled`, `text`, `textFont`, and numeric px lengths. Stop dual-writing `content`/`font`/badge `position`.
  - Preserve stored `banner.textSize` and `page-border.style` on edit (adding editor controls for them is optional follow-up).
- **`src/components/organisms/configuration-form.ts` & extraction/transformation builders**
  - Emit canonical `Trigger` (`host` / `regex`), `Extraction` (`domain`, `subdomain`, `url`, `query`, `cookie`, `local-storage`, `session-storage`, `meta` with `capture`), `Transformation` (incl. `coalesce` read-only or editable), and `Action` shapes.
  - Validate on Save using `validateConfiguration` from `src/schema/validate.ts`: block save on all errors AND on predicate warnings (mapping `ValidationIssue.path` to rows).
  - Always generate/preserve `id` on actions and extractions and use it as the `ReorderableList` key.
- **`src/components/molecules/action-type-label.ts`, `action-display.ts`, `ActionThumbnail.tsx`, `ManagementView.tsx`**
  - Update switch cases to canonical kebab-case types and `enabled`; remove `ribbon` and legacy aliases.

---

## Step 6: Legacy Code Deletion, Tests & Stories

- Delete `src/schema/labeler-rules.ts`, `src/schema/labeler-rules.test.ts`, and `src/schema/labeler-rules.schema.json`.
- Delete `src/engine/rules/` (`rule-evaluator.ts`, `comparison.ts`, `index.ts`) and `isLegacyLabel()` from `pipeline-evaluator.ts`.
- Update unit tests across `src/schema/`, `src/engine/`, `src/services/`, `src/background/`, `src/content/`, and `src/components/`.
- Add dedicated regression tests for:
  - Pre-parse `schemaVersion > 1` (`"This file is from a newer Labeler. Update Labeler."`) and missing `schemaVersion`.
  - Strict unknown-key rejection at every stage.
  - All Layer 2 errors and warnings (duplicate IDs, duplicate extraction `targetVariable`, RE2 errors, duplicate regex flags, `banner.positionMode` on bottom, undeclared/invalid `{{...}}` templates, predicate warning allowed on import / blocked in editor, bare `$VAR` warning, `*.` + `includeSubdomains` warning, undeclared transform source warning).
  - `coalesce` (`skipEmpty: false` vs `true`), `banner.textSize`, `page-border.style`, universal extraction `capture`, `meta.jsonPath`, and removal of implicit template reads.
  - Spec-example validation test: validate canonical JSON examples from `specs/**/*.md` against Layer 1 + Layer 2.
- Update Storybook stories (replacing `as Configuration` casts with `satisfies Configuration`), `README.md`, `store-assets/demo-configurations.json`, and Playwright E2E specs (`tests/e2e/`).

---

## Step 7: Deferred Follow-Up PRs (Tracked Separately)

1. **B3 Runtime Fix (separate PR in extension repo):** Have the content script send the resolved `browser-tab` action (title, color, `groupTab`) to the background worker so tab groups stay consistent when `text` or `predicate` uses page data (cookies, storage, meta).
2. **Website Sync & Bug Closure (separate PR in workspace repo, blocks website launch):**
   - Copy regenerated `labeler/schemas/v1/config.schema.json` to `website/public/schemas/v1/config.schema.json`.
   - Update `website/src/content/docs/docs/reference/`, `recipes/*.md`, `specs/remote-sync-protocol.md`, and `tasks/site-data/*.md` to canonical v1 JSON.
   - Close superseded bug reports in `tasks/extension-bugs/` (`03-page-border-style.md`, `04-banner-text-size.md`, `06-ribbon-action-type.md`, `08-spec-drift.md`, `09-validation-gaps.md`).
3. **Post-v1.0 Additive Enhancements:** M4 (templated CSS colors), editor UI controls for `page-border.style` and `banner.textSize`.

---

## Verification Checklist

- [ ] `bun run schema` produces no diff against `schemas/v1/config.schema.json`.
- [ ] `bun test` passes with zero failures (including `zod-jitless.test.ts`, `bundle-imports.test.ts`, and `json-schema.test.ts`).
- [ ] `bun run lint` adds zero new lint errors.
- [ ] `bun run build` succeeds for both `build/chrome/` and `build/firefox/`.
- [ ] `MOCK_BASE_PORT=4200 bun run test:e2e` passes end to end.
