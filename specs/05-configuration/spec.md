# Specification: 05 - Configuration & Team Sync Engine

## 1. Functional Requirements
1. **User-Provided Configuration Name**: Each configuration must have a user-provided, human-readable name stored in the configuration (`name: string`, matching `/\S/`). This allows users to identify, organize, search, and manage configurations in both the side panel UI and version-controlled JSON files.
2. **JSON Storage & Serialization**: All extension configuration state (configurations, triggers, extractions, transformations, actions) is stored as declarative, human-readable v1 JSON. Sync provider settings (URL, branch, interval, credentials, ETag) live in separate local extension settings and are **never** stored inside the portable `ConfigurationFile` envelope.
3. **Single-Key Library Storage (`"library"`)**:
   - The storage layer reads and writes a single source key `"library"` in `chrome.storage.local` (and in the dev/Storybook `localStorage` fallback), holding the versioned envelope:
     ```json
     { "schemaVersion": 1, "configurations": [ ... ] }
     ```
   - Legacy dual-key storage (`"configurations"` and `"labeler_rules"`) is removed in v1.
4. **Live Change Broadcasting**:
   - The storage engine subscribes to `chrome.storage.onChanged` and window storage events.
   - Any mutation in the side panel immediately broadcasts to all active tab content scripts via the derived Validated Copy, triggering real-time re-evaluation without page refresh.
5. **Two-Layer Schema Enforcement**:
   - **Writes (editor save, full import, share paste)** run the pre-parse `schemaVersion` check + Layer 1 structural Zod validation + Layer 2 semantic validation (`specs/05-configuration/json-schema/spec.md`).
   - **Storage loading (`"library"`)** runs the pre-parse `schemaVersion` check + **Layer 1 structural validation only**, per item: invalid items are logged and skipped without dropping healthy configurations. Skipping Layer 2 during storage load guarantees that adding a stricter semantic rule in a future minor release never drops existing stored configurations.
6. **Cross-Session Persistence**: Configurations persist across browser restarts in extension storage under `"library"`.
7. **Schema Versioning (Post-Release Compatibility)**:
   - Pre-release v1 drops legacy `labels`, `rules`, and `uiLabels` formats.
   - Starting at public v1.0, additive optional fields keep `schemaVersion: 1`, and breaking changes increment `schemaVersion` with explicit migrations. A file or stored envelope with `schemaVersion > 1` is rejected with `"This file is from a newer Labeler. Update Labeler."`.
8. **Validated Copy for Content Scripts**:
   - The content script runs on every page, so it does not contain Zod (`src/schema/configuration.ts`, `configuration-file.ts`, `parse.ts`, and `src/services/storage.ts` are forbidden imports in `src/content/`). It reads a derived validated copy instead.
   - The background worker reads `"library"`, validates items with Layer 1 (skipping and logging invalid items), and writes the result to the derived key `"configurations_validated"` in `chrome.storage.local`:
     ```json
     { "version": 2, "configurations": [ ... ] }
     ```
   - `VALIDATED_COPY_VERSION` is `2`, and `SOURCE_KEYS = ["library"]`.
   - The background writes the copy when it starts, when the extension is installed or updated, and after every change to `"library"`. Each write reads storage again, so the last copy always matches the last stored state. It does not write when the copy is unchanged.
   - The derived key is never a source: the side panel, import, export, and sync never read it, and a write to it never triggers a new validation.
   - The content script reads only `"configurations_validated"`. It checks only the shape of each item (an object with a string `id`; `triggers`, `extractions`, `transformations`, and `actions` are arrays when present). It skips and logs an item with a wrong shape and never throws on the host page.
   - When the derived key is missing or has another `version` (for example, an older version `1` copy from a pre-v1 developer profile), the content script renders nothing and asks the background to write it (runtime message `labeler:publish-configurations`). When the background cannot answer, it asks again twice (after 0.5 s and 2 s). The background answers `{ ok }`: `false` when the copy could not be written.
   - The content script re-evaluates when `"configurations_validated"` changes.

---

## 2. Configuration Schema (JSON)

Portable configuration file envelope (`ConfigurationFile`):

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "schemaVersion": 1,
  "metadata": {
    "name": "Team Environment Rules",
    "description": "Standardized labels across company web applications",
    "author": "DevOps Team",
    "updatedAt": "2026-12-12T15:00:00Z"
  },
  "configurations": [
    {
      "id": "prod-environment-guard",
      "name": "Production Guard",
      "enabled": true,
      "triggers": [
        {
          "type": "host",
          "pattern": "app.prod.com"
        }
      ],
      "extractions": [],
      "transformations": [],
      "actions": []
    }
  ]
}
```

### JSON Compatibility Contract
- `schemaVersion` is mandatory and must be the integer literal `1`.
- `configurations` is required and is an array of strict `Configuration` definitions (each with required `id`, `name`, and `triggers` with `minItems: 1`).
- `metadata` is optional (`name`, `description`, `author`, `updatedAt` as ISO 8601 datetime with offset or ISO calendar date).
- Portable files do **not** include a `sync` block and do **not** accept legacy `labels` keys or unknown properties.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration
Feature: Configuration Storage and Lifecycle
  As an extension user
  I want all configurations stored declaratively in versioned v1 JSON under the "library" key
  So that I can identify, persist, backup, and transfer my configurations safely

  Scenario: Load configuration on extension startup
    Given valid v1 JSON exists in storage key "library" with 4 named configurations
    When the extension background service worker boots
    Then the configuration engine must load and parse all 4 configurations
    And the configurations must be registered in the active evaluation cache with their names

  Scenario: Real-time broadcast on storage modification
    Given an active tab with an indicator running on "https://app.prod.com"
    When a configuration is modified or deleted in the extension side panel
    Then the background must publish an updated "configurations_validated" copy
    And the page overlays must re-evaluate and re-render immediately

  Scenario: The background publishes a validated copy for content scripts
    Given storage key "library" holds schemaVersion 1 with 2 valid configurations and 1 invalid item
    When the background worker starts
    Then storage key "configurations_validated" must hold version 2 and the 2 valid configurations
    And the invalid item must stay untouched in "library"

  Scenario: The validated copy follows every configuration change
    Given an active tab with an indicator running on "https://app.prod.com"
    When a configuration is modified in the extension side panel
    Then the background must write the new validated copy
    And the content script must re-evaluate from the new copy and re-render

  Scenario: A missing or stale validated copy is rebuilt on request
    Given storage key "library" holds 1 valid configuration
    And storage key "configurations_validated" is missing or has version 1
    When a page loads
    Then the content script must ask the background to publish the copy
    And the indicator must appear when the copy arrives

  Scenario: A malformed item in the validated copy does not break the page
    Given storage key "configurations_validated" holds version 2 and an item that is not an object
    When a page loads
    Then the content script must skip and log that item
    And it must evaluate the other configurations

  Scenario: Reject corrupted storage payload gracefully
    Given corrupted data in storage key "library"
    When the extension attempts to load configuration
    Then the engine must catch the error without crashing
    And preserve safe fallback behavior
```
