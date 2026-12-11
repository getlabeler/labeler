# Schema v1 Migration & Implementation Plan

Follows `CLAUDE.md` rules (**Specs first**, **Schema first**, `bun test` / `bun run build` / `bun run test:e2e`).

> **Prerequisite:** Confirm the four open choices in [`README.md` §4](./README.md#small-choices-to-confirm-before-step-1) before starting Step 1.

---

## Step 1: Specs, `glossary.md`, and `CLAUDE.md`

Update the source-of-truth documents first so no future task or agent re-introduces legacy shapes.

- **`CLAUDE.md`**
  - Update **Mental model**:
    - Change "must stay backwards compatible" → "pre-release v1 schema (no legacy compatibility); backwards-compatible additive evolution begins at public v1.0 release".
    - Change dual-key storage note (`configurations` + `labeler_rules`) → single key `configurations` + derived `configurations_validated`.
    - Update Code map entry for `src/schema/` (remove `labeler-rules.ts`).
- **`glossary.md`**
  - Update action type names to `kebab-case` (`page-border`, `banner`, `corner-badge`, `diagonal-banner`, `browser-tab` / `tab-title`).
  - Update extraction source names (`url`, `domain`, `query`, `cookie`, `local-storage`, `session-storage`, `meta`).
  - Update `Enabled / Disabled` entry if renaming `isActive` → `enabled`.
  - Replace **Dual-Key Storage Contract** (§4) with single-key `configurations` + `configurations_validated`.
- **Stage & Config Specs (`specs/`)**
  - `specs/spec.md`: update canonical JSON example and remove `labels` fallback contract.
  - `specs/01-trigger/spec.md` & `domain-match/` & `regex/`: document the three trigger types (`domain`, `wildcard`, `regex`), explicit `target: "url" | "host" | "path"` (default `"url"`), and remove legacy `match` / wildcard normalization notes.
  - `specs/02-extract/spec.md` & sub-specs (`url/`, `domain/`, `query-parameter/`, `cookies/`, `storage/`, `meta-tag/`):
    - Merge `path` into `url` (`part: "pathname"`), add `href` to `url`.
    - Replace `SUBDOMAIN_1..3`/`SUBDOMAIN_N` with `part: "subdomain"` + `index`.
    - Document `capture: { pattern, group }` across all extraction types, unified `key`, and `meta.jsonPath`.
    - Fix bare `$VAR` vs `{{$VAR}}` examples and query default (`undefined`, not `""`).
  - `specs/03-transform/spec.md`: confirm alignment (no structural changes needed).
  - `specs/04-action/spec.md` & sub-specs (`banners/`, `borders/`, `corner-badges/`, `diagonal-banner/`, `tab-title/`):
    - Replace all bare `$VAR` template examples with `{{$VAR}}`.
    - Use `kebab-case` types, unified `text` and `textFont`, numeric px lengths, and centralized defaults.
    - Remove legacy aliases (`top_banner`, `bottom_banner`, `cornerBadge`, `tabTitle`, `bannerSize`, object `content`, config-level `border`/`banners` normalization, `ribbon`).
  - `specs/05-configuration/spec.md`, `json-schema/spec.md`, `import-export/spec.md`, `share-configuration/spec.md`:
    - Document `schemaVersion: 1`, remove `sync` from portable envelope, remove `labels` / bare-array import, point `json-schema/spec.md` §2 to the generated `schemas/v1/config.schema.json`, and specify strict unknown-key rejection on import.
  - Root `specs/remote-sync-protocol.md`: update sample payload to the canonical v1 `Configuration` shape (keeping `versionHash`/`readOnly` in the outer sync response envelope).

---

## Step 2: `src/schema/` & Published JSON Schema

- **`src/schema/values.ts`** (Zod-free, imported by engine, editor, and content script)
  - Export `SCHEMA_VERSION`, `BADGE_CORNERS`, `TRIGGER_DEFAULTS`, `EXTRACTION_DEFAULTS`, `TRANSFORMATION_DEFAULTS`, `ACTION_DEFAULTS`, and enum tuple constants.
  - Remove `DOMAIN_SOURCE_VARIABLES` (`SUBDOMAIN_1..3` / `SUBDOMAIN_N`) and `normaliseDomainSourceVariable`.
- **`src/schema/configuration.ts`**
  - Implement strict `z.discriminatedUnion` schemas for `triggerSchema`, `extractionSchema`, `transformationSchema`, and `actionSchema` using `z.strictObject` and **no `.default()` calls**.
  - Delete `genericExtractionSchema` and the unused standalone `storageExtractionSchema` / `cookieExtractionSchema` / `metaExtractionSchema` duplicates (their definitions become members of `extractionSchema` directly).
  - Enforce `name: z.string().trim().min(1)` (or non-blank regex) and `id: z.string().trim().min(1)` and `triggers: z.array(triggerSchema).min(1)`.
- **`src/schema/configuration-file.ts`**
  - Require `schemaVersion: z.literal(1)`, `metadata.updatedAt` as ISO date-time, strict `configurationFileSchema`.
- **`src/schema/validate.ts`** (new — Layer 2 semantic validator)
  - Implement `validateConfiguration(config)` and `validateConfigurationFile(raw)`:
    - `schemaVersion > 1` check with upgrade error message.
    - Unique `configuration.id` across bundle; unique `transformation.id` within configuration.
    - RE2 compilation via `compilePattern` for regex triggers, extraction `capture.pattern`, and `regex-replace` (plus duplicate-flag check).
    - Cross-field checks (`domain.index` only with `part === "subdomain"`; `banner.positionMode` only on `position !== "bottom"`).
    - Action `predicate` validation via `validatePredicate`.
    - Optional non-blocking warnings (e.g., bare `$VAR` in action `text`).
- **Regenerate `schemas/v1/config.schema.json`** via `bun run schema` and update `src/schema/json-schema.test.ts`.

---

## Step 3: Editor Drafts & Side Panel UI

- **`src/components/organisms/action-draft.ts`**
  - Initialize defaults from `ACTION_DEFAULTS` in `src/schema/values.ts`.
  - Stop dual-writing `text`+`content`, `textFont`+`font`, and `corner`+`position`.
  - Save numeric px lengths (`height`, `width`, `textSize`, `distanceFromCorner`) instead of `"Npx"` strings.
  - Remove legacy `tab`, `border`, `badge` branches from `draftFromAction` and `buildActionFromDraft`.
  - Add `style` selector for `page-border` and `textSize` input for `banner` (optional UI follow-up if keeping editor minimal initially, while preserving stored values on edit).
- **`src/components/organisms/configuration-form.ts` & `src/components/molecules/extraction-merge.ts` & `extraction-source-types.ts`**
  - Build canonical `Extraction` shapes (`type: "url", part: "pathname" | "hash"`, `type: "domain", part`, `type: "query", key`, `type: "local-storage" | "session-storage" | "cookie" | "meta"`, `capture: { pattern, group }`).
  - Use `validateConfiguration` from `src/schema/validate.ts` on Save so editor and import cannot diverge.
  - Keep ephemeral client-only row keys (`uiKey`) for `ExtractionData` and `ActionsList` `ReorderableList` rows instead of using array indices (`getKey={(_, i) => String(i)}`) or persisting UI keys in JSON.
- **`src/components/molecules/action-type-label.ts` & `action-display.ts` & `ActionThumbnail.tsx`**
  - Update switch cases to the canonical `kebab-case` action types; remove `ribbon` / legacy aliases.

---

## Step 4: Engine Readers & Render Model

- **Move render model out of `src/schema/`:**
  - Create `src/engine/actions/resolved-indicator.ts` for internal resolved indicator types (replacing `Banner` imported from `src/schema/labeler-rules.ts`).
- **Triggers (`src/engine/triggers/trigger-evaluator.ts`)**
  - Switch cleanly on `trigger.type` (`"domain" | "wildcard" | "regex"`).
  - Remove `trigger.match`, implicit `*` handling in `"domain"`, and `matchType: "regex"`.
  - Implement explicit `target: "url" | "host" | "path"` on `"regex"` using `TRIGGER_DEFAULTS`.
- **Extractions (`src/engine/extractions/`)**
  - Simplify `domain-extractor.ts` to read `part` + `index` (using `EXTRACTION_DEFAULTS.subdomainIndex`).
  - Simplify `extraction-evaluator.ts`: remove `ext.source`, `ext.variable`, `ext.paramKey`, `subdomainLevel` fallbacks; apply `jsonPath` on `meta` too; apply `applyPatternCapture` uniformly on every extraction type using `ext.capture`.
  - Simplify `pattern-capture.ts` to accept `capture: { pattern, group }` (`typeof group === "string"` = named, `typeof group === "number"` = positional).
- **Actions (`src/engine/actions/banner-resolver.ts`, `diagonal-banner.ts`, `src/content/renderer.ts`)**
  - Read defaults from `ACTION_DEFAULTS`.
  - Remove `action.content`, `action.font`, `action.pushContent`, `action.position` (for badge), and `border`/`badge`/`tab`/`ribbon` branches.
  - Wire `banner.textSize` and `page-border.style` (`el.style.borderStyle`) through to `renderer.ts`.
  - Remove `parsePxLength` string-unit parsing (fields are validated numbers).
- **Pipeline & Watched Keys (`src/engine/pipeline/`)**
  - Remove `enabled` vs `isActive` dual checks.
  - Simplify `watched-keys.ts` to read canonical `extraction.key` on `cookie`, `local-storage`, `session-storage`, `meta` (no legacy `rules` or `uiLabels` template scanning).
  - Remove implicit template fallbacks (`{{hostname}}`, `{{path}}`, `?env=` query fallbacks) from `interpolateString` if you want templates strictly bound to declared variables (recommended — verify against tests first).

---

## Step 5: Delete Legacy Code

- Delete `src/schema/labeler-rules.ts`, `src/schema/labeler-rules.test.ts`, and `src/schema/labeler-rules.schema.json`.
- Delete `src/engine/rules/` (`rule-evaluator.ts`, `comparison.ts`, `index.ts`) and `isLegacyLabel()` from `pipeline-evaluator.ts`.
- Clean up `src/services/storage.ts`:
  - Remove `STORAGE_KEY = "labeler_rules"` dual-key reads/writes (keep only `"configurations"` + derived `"configurations_validated"`).
  - Remove `labelSchema` fallback in `parseConfigItem()`.
  - Remove backward-compatibility section (`getLabels`, `saveLabels`, `addLabel`, `updateLabel`, `deleteLabel`, legacy `exportConfig`, legacy `importConfig`).
- Clean up `src/services/config-transfer.ts` and `src/services/config-share.ts`:
  - Route both through `validateConfigurationFile` / `validateConfiguration`.
  - Remove `withoutLegacyEnabled()` and `labels` key fallback in `findItems()`.

---

## Step 6: Tests, Stories, README & E2E Seeds

- Update unit tests in `src/schema/`, `src/engine/`, `src/services/`, `src/background/`, `src/content/`, and `src/components/`.
- Add dedicated regression tests for:
  - `schemaVersion > 1` rejection on import and share paste.
  - Strict unknown-key rejection at every stage.
  - Layer 2 semantic errors (RE2 lookahead/backreference, invalid predicate, undeclared variable, duplicate config/step IDs, `banner.positionMode` on bottom banner, `domain.index` on non-subdomain).
  - `banner.textSize`, `page-border.style`, universal extraction `capture`, and `meta.jsonPath`.
  - Spec-example validation test: extract JSON blocks from `specs/**/*.md` and assert every example passes Layer 1 + Layer 2 cleanly.
- Update Storybook stories (`*.stories.tsx`), `README.md` examples, `store-assets/demo-configurations.json`, and Playwright E2E seeds (`tests/e2e/`).

---

## Step 7: Website Sync & Bug Closure (Workspace Repo)

- Copy regenerated `labeler/schemas/v1/config.schema.json` to `website/public/schemas/v1/config.schema.json`.
- Update `website/src/content/docs/docs/reference/` (`configuration-schema.md`, `triggers.md`, `extractors.md`, `actions.md`) and `recipes/*.md`, and validate every JSON block against `config.schema.json` (e.g. with `ajv` or Zod).
- Update `tasks/site-data/*.md` drafts to the canonical v1 schema.
- Close superseded bug reports in `tasks/extension-bugs/`:
  - `03-page-border-style.md` (implemented)
  - `04-banner-text-size.md` (implemented)
  - `06-ribbon-action-type.md` (removed)
  - `08-spec-drift.md` (resolved in Step 1)
  - `09-validation-gaps.md` (resolved in Step 2)

---

## Verification Checklist

- [ ] `bun run schema` produces no diff against `schemas/v1/config.schema.json`.
- [ ] `bun test` passes with zero failures (including `zod-jitless.test.ts`, `bundle-imports.test.ts`, and `json-schema.test.ts`).
- [ ] `bun run lint` adds zero new lint errors.
- [ ] `bun run build` succeeds for both `build/chrome/` and `build/firefox/`.
- [ ] `MOCK_BASE_PORT=4200 bun run test:e2e` passes end to end.
