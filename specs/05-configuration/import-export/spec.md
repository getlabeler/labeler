# Specification: 05.2 - JSON File Import & Export

## 1. Functional Requirements
1. **Export Workflow**: Serializes stored rules into a formatted JSON file with version and timestamp metadata.
2. **Import Validation**: Validates imported JSON files against the configuration schema before writing to storage. Malformed files must be rejected without mutating existing rules.
3. **Conflict Resolution Strategies**:
   - `overwrite`: Replaces all current local rules with the imported file.
   - `merge-skip`: Keeps existing local rules; adds only rules with unique new IDs.
   - `merge-replace`: Overwrites matching rule IDs with the imported definition and appends new ones.

---

## 2. Configuration Schema (JSON)

```json
{
  "$schema": "https://labeler.dev/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "metadata": {
    "name": "Exported Labeler Rules",
    "updatedAt": "2026-11-15T15:30:00Z"
  },
  "labels": [
    {
      "id": "rule-prod-01",
      "name": "Production Alert",
      "isActive": true,
      "trigger": {
        "type": "domain",
        "pattern": "app.prod.com"
      },
      "uiFlags": {
        "border": {
          "width": "4px",
          "color": "#FF0000"
        }
      }
    }
  ]
}
```

### JSON Compatibility Contract
- The exported JSON format is identical to the canonical configuration schema, guaranteeing that exported files can be re-imported without modification.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @import-export
Feature: JSON Import and Export Workflows
  As an extension user
  I want to export and import my rules via JSON files
  So that I can transfer configurations between browsers and back them up

  Scenario: Export rules to downloaded JSON file
    Given 5 rules exist in extension storage
    When the user triggers "Export Configuration"
    Then a file named "labeler-config.json" should be downloaded
    And the downloaded file must contain valid JSON with 5 rule definitions

  Scenario: Import configuration with merge conflict resolution
    Given an existing rule with ID "rule-1" named "Local Rule 1"
    And an imported JSON file containing:
      | ID     | Name              |
      | rule-1 | Updated Remote 1  |
      | rule-2 | New Rule 2        |
    When the user imports the file with strategy "merge-replace"
    Then storage should contain 2 rules
    And rule "rule-1" should have name "Updated Remote 1"
    And rule "rule-2" should have name "New Rule 2"

  Scenario: Prevent import of corrupted JSON file
    Given a file containing syntax errors: "{\"labels\": [unclosed"
    When the user attempts to import the file
    Then the import must be blocked
    And a clear error alert must indicate JSON syntax error
    And existing rules in storage must remain unchanged
```
