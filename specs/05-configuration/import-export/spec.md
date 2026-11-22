# Specification: 05.2 - JSON File Import & Export

## 1. Functional Requirements
1. **Export Workflow**: Serializes stored configurations into a formatted, human-readable JSON file with version and timestamp metadata.
2. **Import Validation**: Validates imported JSON files against the configuration schema before writing to storage. Malformed files must be rejected without mutating existing rules.
3. **Conflict Resolution Strategies**:
   - `overwrite`: Replaces all current local configurations with the imported file.
   - `merge-skip`: Keeps existing local configurations; adds only configurations with unique new IDs.
   - `merge-replace`: Overwrites matching configuration IDs with the imported definition and appends new ones.

---

## 2. Configuration Schema (JSON)

```json
{
  "$schema": "https://labeler.dev/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "metadata": {
    "name": "Exported Labeler Rules",
    "updatedAt": "2026-11-22T15:30:00Z"
  },
  "configurations": [
    {
      "id": "config-prod-01",
      "name": "Production Alert",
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
      "actions": [
        {
          "type": "page_border",
          "width": "4px",
          "color": "#FF0000"
        }
      ]
    }
  ]
}
```

### JSON Compatibility Contract
- The exported JSON format is identical to the canonical configuration schema, guaranteeing that exported files can be re-imported without modification.
- Legacy exported files using the `"labels"` collection key or `"uiFlags"` structure must be imported and normalized forward transparently.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @import-export
Feature: JSON Import and Export Workflows
  As an extension user
  I want to export and import my rules via JSON files
  So that I can transfer configurations between browsers and back them up

  Scenario: Export configurations to downloaded JSON file
    Given 5 configurations exist in extension storage
    When the user triggers "Export Configuration"
    Then a file named "labeler-config.json" should be downloaded
    And the downloaded file must contain valid JSON with 5 configuration definitions conforming to the canonical schema

  Scenario: Import configuration with merge conflict resolution
    Given an existing configuration with ID "config-1" named "Local Config 1"
    And an imported JSON file containing:
      | ID       | Name              |
      | config-1 | Updated Remote 1  |
      | config-2 | New Config 2      |
    When the user imports the file with strategy "merge-replace"
    Then storage should contain 2 configurations
    And configuration "config-1" should have name "Updated Remote 1"
    And configuration "config-2" should have name "New Config 2"

  Scenario: Prevent import of corrupted JSON file
    Given a file containing syntax errors: "{\"configurations\": [unclosed"
    When the user attempts to import the file
    Then the import must be blocked
    And a clear error alert must indicate JSON syntax error
    And existing configurations in storage must remain unchanged
```
