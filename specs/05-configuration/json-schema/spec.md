# Specification: 05.1 - JSON Schema, Two-Layer Validation & Version Migrations

## 1. Functional Requirements
1. **User-Provided Name & Non-Blank Identifiers**: Every configuration requires non-blank `id` and `name` (`/\S/`). Non-blank strings never mutate on parse (no `.trim()` side effects; JSON Schema emits `pattern: "\\S"`).
2. **Pre-Parse Version Gate**:
   - Before Layer 1 structural validation runs, raw input is inspected for `schemaVersion`:
     - If `schemaVersion > 1`, parsing rejects immediately with: `"This file is from a newer Labeler. Update Labeler."`.
     - If `schemaVersion` is missing or not integer `1`, parsing rejects with a clear v1 envelope error.
   - Future migrations (e.g. v1 → v2) run between the version gate and Layer 1.
3. **Layer 1 — Strict Structural Schema (Zod ↔ JSON Schema 1:1)**:
   - Every object in the file envelope and all four pipeline stages is strict (`additionalProperties: false` — unknown properties are **rejected**).
   - Every stage uses a strict discriminated union (`triggers` by `type`, `extractions` by `type`, `transformations` by `operation`, `actions` by `type`).
   - Schemas declare **no** `.default()` and **no** `.refine()`/`.superRefine()` checks that disappear from JSON Schema, keeping Zod and the published `schemas/v1/config.schema.json` in exact 1:1 alignment. All default values live in the Zod-free module `src/schema/values.ts`.
   - Cardinality:
     - `triggers`: array with `minItems: 1`.
     - `extractions`: optional array (default `[]`).
     - `transformations`: optional array (default `[]`).
     - `actions`: optional array (default `[]`).
4. **Layer 2 — Semantic Validation (`src/schema/validate.ts`, Zod-free)**:
   - Runs after Layer 1 on all write paths (full import, share paste, side panel editor) and returns `{ ok, errors, warnings }` where each `ValidationIssue` has `{ path: PropertyKey[]; message: string; severity: "error" | "warning" }`.
   - "Declared variables" means all extraction `targetVariable` values plus all transformation output variable names (`targetVariable ?? sourceVariable`) in the same configuration.
   - **Blocking Errors (block import, share paste, and editor save)**:
     - Invalid or newer `schemaVersion` (pre-parse gate).
     - Any Layer 1 structural / unknown-key / range error.
     - Duplicate `configuration.id` within a bundle.
     - Duplicate `transformation.id` within a configuration.
     - Duplicate extraction `targetVariable` within a configuration.
     - Invalid RE2 regex (`regex` trigger `pattern`, extraction `capture.pattern`, `regex-replace` `pattern`) or duplicate flags in `regex-replace` `flags`.
     - `banner.positionMode` present when `position === "bottom"`.
     - Invalid or undeclared `{{...}}` template token in action `text` (any `{{...}}` token that is not `{{$NAME}}` referencing a declared variable).
   - **Non-Blocking Warnings (do NOT block import or share paste)**:
     - Invalid or undeclared action `predicate` (imported configuration still loads and its action card shows `skipped-invalid` / `Never shows`; **editor save still blocks on predicate warnings**).
     - Bare `$NAME` matching a declared variable outside `{{ }}` in action `text`.
     - `host` trigger whose `pattern` starts with `*.` and has `includeSubdomains: true`.
     - Transformation referencing an undeclared `sourceVariable`.
5. **Storage Loading Scope**:
   - Storage loading (`"library"`) runs the version gate + Layer 1 only, per item, skipping invalid items without running Layer 2.

---

## 2. Published JSON Schema

The authoritative machine-readable JSON Schema (Draft 2020-12) is generated directly from `configurationFileSchema` in `src/schema/configuration-file.ts` via `bun run schema` and published at:

- Repository artifact: `schemas/v1/config.schema.json`
- Canonical `$id`: `https://getlabeler.com/schemas/v1/config.schema.json`

### Summary of Canonical v1 Structure
- **Envelope (`ConfigurationFile`, strict)**:
  - `$schema?: string`
  - `schemaVersion: 1` (required literal)
  - `metadata?: { name?: string, description?: string, author?: string, updatedAt?: ISO-8601 datetime with offset | ISO-8601 date }` (strict)
  - `configurations: Configuration[]` (required)
- **Configuration (strict)**: `id` (`/\S/`), `name` (`/\S/`), `description?`, `enabled?` (default `true`), `triggers` (`minItems: 1`), `extractions?`, `transformations?`, `actions?`.
- **Triggers (`type`, strict)**:
  - `host`: `pattern` (`/\S/`), `includeSubdomains?` (boolean, default `false`).
  - `regex`: `pattern` (`/\S/`), `target?` (`"url" | "host" | "path"`, default `"url"`), `caseSensitive?` (boolean, default `false`).
- **Extractions (`type`, strict; base: `id?`, `targetVariable`, `defaultValue?`, `capture?: { pattern, group? }`)**:
  - `domain`: `part` (`"tld" | "domain"`).
  - `subdomain`: `index?` (integer ≥ 1, default `1`).
  - `url`: `part` (`"href" | "hostname" | "pathname" | "port" | "hash"`).
  - `query`: `key` (`/\S/`).
  - `cookie` | `local-storage` | `session-storage`: `key` (`/\S/`), `jsonPath?` (`/\S/`).
  - `meta`: `key` (`/\S/`), `attribute?` (`"name" | "property"`, default `"name"`), `jsonPath?` (`/\S/`).
- **Transformations (`operation`, strict; base: `id`, `sourceVariable`, `targetVariable?`)**:
  - `to-upper`, `to-lower`, `capitalize`, `trim`, `base64-decode`, `url-decode`, `split-take`, `slice`, `truncate`, `replace`, `replace-all`, `regex-replace`, `lookup`, `coalesce` (`others: VariableName[]` min 1, `skipEmpty?: boolean` default `false`).
- **Actions (`type`, strict; base: `id?`, `enabled?`, `predicate?`)**:
  - `banner`: `position?`, `positionMode?`, `text`, `color?`, `textColor?`, `opacity?`, `height?` (`> 0`), `textFont?`, `textSize?` (`> 0`, default `14`).
  - `diagonal-banner`: `corner?`, `text`, `color?`, `textColor?`, `opacity?`, `textFont?`, `textSize?` (`> 0`, default `14`), `height?` (`> 0`, default `32`), `angle?` (`0..90`, default `45`), `distanceFromCorner?` (`>= 0`, default `48`).
  - `corner-badge`: `corner?`, `text`, `color?` (default `"#2e7d32"`), `textColor?`, `opacity?`, `textFont?`, `textSize?` (`> 0`, default `12`).
  - `page-border`: `color?`, `width?` (`> 0`, default `4`), `style?` (`"solid" | "dashed" | "double"`, default `"solid"`), `opacity?`, `pulse?`, `pulseDuration?` (`> 0`, default `3`), `flash?`.
  - `browser-tab`: `text`, `mode?` (`"prefix" | "suffix" | "replace"`, default `"prefix"`), `color?`, `groupTab?` (default `false`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @schema
Feature: JSON Schema Validation, Version Gate, and Layer 2 Semantics
  As the configuration system
  I want strict v1 structural validation and shared Layer 2 semantic checks
  So that configurations are cleanly identified, unambiguous, and safe

  Scenario: Validate conforming v1 configuration file
    Given a configuration JSON payload with schemaVersion 1, name "Production Database Guard", and 1 host trigger
    When parsed by the configuration validator
    Then validation should succeed without errors
    And the parsed object should preserve the name "Production Database Guard" without mutating whitespace

  Scenario: Reject file from a newer schema version before Layer 1 parse
    Given a configuration JSON payload with "schemaVersion": 2
    When parsed by the configuration validator
    Then validation must fail immediately
    And the error message must read "This file is from a newer Labeler. Update Labeler."

  Scenario: Reject configuration missing user-provided name
    Given a configuration JSON payload missing the "name" property:
      """
      {
        "schemaVersion": 1,
        "configurations": [{
          "id": "unnamed-rule",
          "triggers": [{ "type": "host", "pattern": "app.com" }]
        }]
      }
      """
    When parsed by the configuration validator
    Then validation should fail
    And the error details must pinpoint the missing "name" field

  Scenario: Reject configuration with whitespace-only name
    Given a configuration JSON payload with name "   ":
      """
      {
        "schemaVersion": 1,
        "configurations": [{
          "id": "blank-name-rule",
          "name": "   ",
          "triggers": [{ "type": "host", "pattern": "app.com" }]
        }]
      }
      """
    When parsed by the configuration validator
    Then validation should fail
    And the error details must indicate that "name" cannot be blank

  Scenario: Reject unknown properties strictly
    Given a configuration JSON payload with an unknown property "sync" on the envelope
    When parsed by the configuration validator
    Then validation should fail

  Scenario: Accept both ISO datetime with offset and ISO date for metadata.updatedAt
    Given a configuration file with metadata.updatedAt "2026-12-12"
    And another configuration file with metadata.updatedAt "2026-12-12T20:00:00Z"
    When parsed by the configuration validator
    Then both files should pass validation

  Scenario: Invalid predicate produces a warning rather than a blocking import error
    Given a configuration file whose action has predicate "$UNDECLARED == 'prod'"
    When Layer 2 semantic validation runs
    Then validation should return ok true with a warning for the action predicate
```
