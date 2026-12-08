# Specification: 05 - Configuration & Team Sync Engine

## 1. Functional Requirements
1. **User-Provided Configuration Name**: Each configuration must have a user-provided, human-readable name stored in the configuration (`name: string`). This allows users to identify, organize, search, and manage configurations in both the side panel UI and version-controlled JSON files.
2. **JSON Storage & Serialization**: All extension configuration state (configurations, triggers, extractions, transformations, actions, sync options) is stored as declarative, human-readable JSON.
3. **Storage Dual-Key Compatibility**:
   - The storage layer must read and write to both `configurations` and `labeler_rules` storage keys in `chrome.storage.local` (and dev `localStorage` fallback).
   - This guarantees that automated test runners, remote synchronizers, and legacy consumers can read or seed either key transparently.
4. **Live Change Broadcasting**:
   - The storage engine subscribes to `chrome.storage.onChanged` and window storage events.
   - Any mutation in the side panel immediately broadcasts to all active tab content scripts, triggering real-time re-evaluation without page refresh.
5. **Schema Enforcement**: All configurations must be validated before writing to extension storage or activating in memory. Malformed data must be rejected with descriptive errors.
6. **Cross-Session Persistence**: Configurations persist across browser restarts in extension storage.
7. **Backwards Compatibility**: The configuration engine must parse older schema versions (`labels` key, legacy `rules`, and `uiLabels`) and normalize them forward automatically without data loss.
8. **Validated Copy for Content Scripts**:
   - The content script runs on every page, so it does not contain the schema library. It reads a validated copy instead.
   - The background worker validates the stored configurations with the schemas (the same parse as the side panel: invalid items are skipped and logged, legacy items are normalized) and writes the result to the derived key `configurations_validated` in `chrome.storage.local`: `{ "version": 1, "configurations": [ ... ] }`.
   - The background writes the copy when it starts, when the extension is installed or updated, and after every change to `configurations` or `labeler_rules`. Each write reads storage again, so the last copy always matches the last stored state. It does not write when the copy is unchanged.
   - The derived key is never a source: the side panel, import, export and sync never read it, and a write to it never triggers a new validation.
   - The content script reads only the derived key. It checks only the shape of each item (an object with a string `id`; `triggers`, `extractions`, `transformations` and `actions` are arrays when present). It skips and logs an item with a wrong shape. It never throws on the host page.
   - When the derived key is missing or has another `version` (at load, or because it was removed), the content script renders nothing and asks the background to write it (runtime message `labeler:publish-configurations`). When the background cannot answer, it asks again twice (after 0.5 s and 2 s). The background answers `{ ok }`: `false` when the copy could not be written.
   - The side panel computes its list the same way after any change to `configurations` or `labeler_rules`: it reads both keys again, so a removal (`storage.local.clear()`) or a legacy `labels` object gives the same result in the side panel and on the page.
   - The content script re-evaluates when the derived key changes.

---

## 2. Configuration Schema (JSON)

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "metadata": {
    "name": "Team Environment Rules",
    "description": "Standardized labels across company web applications",
    "author": "DevOps Team",
    "updatedAt": "2026-11-22T15:00:00Z"
  },
  "sync": {
    "provider": "github",
    "url": "https://raw.githubusercontent.com/acme-corp/infra-labels/main/labeler.json",
    "branch": "main",
    "autoSync": true,
    "syncIntervalMinutes": 60
  },
  "configurations": [
    {
      "id": "prod-environment-guard",
      "name": "Production Guard",
      "isActive": true,
      "triggers": [
        {
          "type": "domain",
          "pattern": "app.prod.com",
          "matchType": "exact"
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
- `version` is mandatory and follows semantic versioning (e.g. `"1.0.0"`).
- `configurations` is an array of configuration definitions (each containing a mandatory user-provided `name`).
- For backwards compatibility, `labels` is accepted as an alias for `configurations`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration
Feature: Configuration Storage and Lifecycle
  As an extension user
  I want all configurations stored declaratively in JSON with user-provided names and dual-key compatibility
  So that I can identify, persist, backup, and transfer my configurations safely

  Scenario: Load configuration on extension startup
    Given valid JSON configuration exists in local storage with 4 named configurations
    When the extension background service worker boots
    Then the configuration engine must load and parse all 4 configurations
    And the configurations must be registered in the active evaluation cache with their names

  Scenario: Real-time broadcast on storage modification
    Given an active tab with an indicator running on "https://app.prod.com"
    When a configuration is modified or deleted in the extension side panel
    Then storage change listeners must trigger in the content script
    And the page overlays must re-evaluate and re-render immediately

  Scenario: The background publishes a validated copy for content scripts
    Given storage key "configurations" holds 2 valid configurations and 1 invalid item
    When the background worker starts
    Then storage key "configurations_validated" must hold version 1 and the 2 valid configurations, normalized by the schema
    And the invalid item must stay untouched in "configurations"

  Scenario: The validated copy follows every configuration change
    Given an active tab with an indicator running on "https://app.prod.com"
    When a configuration is modified in the extension side panel
    Then the background must write the new validated copy
    And the content script must re-evaluate from the new copy and re-render

  Scenario: A missing validated copy is rebuilt on request
    Given storage key "configurations" holds 1 valid configuration
    And storage key "configurations_validated" is missing
    When a page loads
    Then the content script must ask the background to publish the copy
    And the indicator must appear when the copy arrives

  Scenario: A malformed item in the validated copy does not break the page
    Given storage key "configurations_validated" holds an item that is not an object
    When a page loads
    Then the content script must skip and log that item
    And it must evaluate the other configurations

  Scenario: Reject corrupted storage payload
    Given corrupted non-JSON data in storage key "configurations"
    When the extension attempts to load configuration
    Then the engine must catch the parsing error
    And preserve the existing in-memory fallback state
    And flag a recoverable warning in the UI
```
