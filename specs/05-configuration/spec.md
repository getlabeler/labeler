# Specification: 05 - Configuration & Team Sync Engine

## 1. Functional Requirements
1. **User-Provided Configuration Name**: Each configuration must have a user-provided, human-readable name stored in the configuration (`name: string`). This allows users to identify, organize, search, and manage configurations in both the popup UI and version-controlled JSON files.
2. **JSON Storage & Serialization**: All extension configuration state (configurations, triggers, extractions, transformations, actions, sync options) is stored as declarative, human-readable JSON.
3. **Schema Enforcement**: All configurations must be validated before writing to extension storage or activating in memory. Malformed data must be rejected with descriptive errors.
4. **Cross-Session Persistence**: Configurations persist across browser restarts in extension storage.
5. **Backwards Compatibility**: The configuration engine must parse older schema versions and normalize them forward automatically without data loss.

---

## 2. Configuration Schema (JSON)

```json
{
  "$schema": "https://labeler.dev/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "metadata": {
    "name": "Team Environment Rules",
    "description": "Standardized labels across company web applications",
    "author": "DevOps Team",
    "updatedAt": "2026-11-15T15:00:00Z"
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
- `version` is mandatory and follows semantic versioning (e.g. `"1.0.0"`).
- `configurations` is an array of configuration definitions (each containing a mandatory user-provided `name`).
- For backwards compatibility, `labels` is accepted as an alias for `configurations`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration
Feature: Configuration Storage and Lifecycle
  As an extension user
  I want all configurations stored declaratively in JSON with user-provided names
  So that I can identify, persist, backup, and transfer my configurations safely

  Scenario: Load configuration on extension startup
    Given valid JSON configuration exists in local storage with 4 named configurations
    When the extension background service worker boots
    Then the configuration engine must load and parse all 4 configurations
    And the configurations must be registered in the active evaluation cache with their names

  Scenario: Reject corrupted storage payload
    Given corrupted non-JSON data in storage key "labeler_config"
    When the extension attempts to load configuration
    Then the engine must catch the parsing error
    And preserve the existing in-memory fallback state
    And flag a recoverable warning in the UI
```
