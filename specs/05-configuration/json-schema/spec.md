# Specification: 05.1 - JSON Schema & Version Migrations

## 1. Functional Requirements
1. **Schema Validation**: All configuration payloads (from storage, file imports, or remote Git sync) must validate against the official JSON Schema.
2. **Cardinality Verification**:
   - `triggers`: Array with at least 1 item (`minItems: 1`).
   - `extractions`: Array with 0 or more items (defaults to `[]`).
   - `transformations`: Array with 0 or more items (defaults to `[]`).
   - `actions`: Array with 0 or more items (defaults to `[]`).
3. **Backwards Compatibility**:
   - Unknown properties in imported JSON must be ignored rather than triggering fatal failures.
   - Legacy rule formats must be automatically migrated forward during loading.

---

## 2. Configuration Schema (JSON Schema)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://labeler.dev/schemas/v1/config.schema.json",
  "title": "LabelerConfiguration",
  "type": "object",
  "required": ["version", "labels"],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+$"
    },
    "metadata": {
      "type": "object",
      "properties": {
        "name": { "type": "string" },
        "description": { "type": "string" },
        "author": { "type": "string" },
        "updatedAt": { "type": "string", "format": "date-time" }
      }
    },
    "sync": {
      "type": "object",
      "properties": {
        "provider": { "type": "string", "enum": ["github", "raw_url", "manual"] },
        "url": { "type": "string" },
        "branch": { "type": "string" },
        "autoSync": { "type": "boolean" },
        "syncIntervalMinutes": { "type": "integer", "minimum": 5 }
      }
    },
    "labels": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "name", "triggers"],
        "properties": {
          "id": { "type": "string" },
          "name": { "type": "string", "minLength": 1 },
          "isActive": { "type": "boolean", "default": true },
          "triggers": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": "object",
              "required": ["type", "pattern"],
              "properties": {
                "type": { "type": "string", "enum": ["domain", "regex"] },
                "pattern": { "type": "string", "minLength": 1 },
                "matchType": { "type": "string", "enum": ["exact", "subdomain", "regex"] },
                "caseSensitive": { "type": "boolean" }
              }
            }
          },
          "extractions": {
            "type": "array",
            "default": [],
            "items": {
              "type": "object",
              "required": ["targetVariable", "source"],
              "properties": {
                "targetVariable": { "type": "string", "pattern": "^\\$[A-Za-z0-9_]+$" },
                "source": { "type": "string", "enum": ["url", "query", "cookie", "localStorage", "sessionStorage"] },
                "key": { "type": "string" },
                "pattern": { "type": "string" },
                "jsonPath": { "type": "string" },
                "defaultValue": { "type": "string" }
              }
            }
          },
          "transformations": {
            "type": "array",
            "default": [],
            "items": {
              "type": "object",
              "required": ["sourceVariable", "operations"],
              "properties": {
                "sourceVariable": { "type": "string" },
                "targetVariable": { "type": "string" },
                "operations": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "required": ["type"],
                    "properties": {
                      "type": { "type": "string", "enum": ["lookup", "transform", "replace"] },
                      "map": { "type": "object", "additionalProperties": { "type": "string" } },
                      "action": { "type": "string", "enum": ["uppercase", "lowercase", "trim", "capitalize"] },
                      "pattern": { "type": "string" },
                      "replacement": { "type": "string" },
                      "default": { "type": "string" }
                    }
                  }
                }
              }
            }
          },
          "actions": {
            "type": "array",
            "default": [],
            "items": {
              "type": "object",
              "required": ["type"],
              "properties": {
                "type": { "type": "string", "enum": ["banner", "tab_title", "page_border", "corner_badge"] },
                "position": { "type": "string", "enum": ["top", "bottom"] },
                "color": { "type": "string" },
                "content": { "type": "string" },
                "opacity": { "type": "number", "minimum": 0, "maximum": 1 },
                "mode": { "type": "string", "enum": ["prefix", "suffix", "replace"] },
                "text": { "type": "string" },
                "width": { "type": "string" },
                "corner": { "type": "string", "enum": ["top-left", "top-right", "bottom-left", "bottom-right"] }
              }
            }
          }
        }
      }
    }
  }
}
```

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @schema
Feature: JSON Schema Validation and Migration
  As the configuration system
  I want strict JSON Schema validation enforcing 1:m triggers and 0:m extractions, transforms, and actions
  So that malformed data cannot corrupt the extension runtime

  Scenario: Validate conforming rule with 2 triggers and 0 actions
    Given a JSON rule with 2 triggers, 0 extractions, 0 transformations, and 0 actions
    When parsed by the configuration validator
    Then validation should succeed without errors
    And the parsed object should match the JSON schema

  Scenario: Reject rule with 0 triggers
    Given a JSON rule with an empty "triggers" array:
      """
      {
        "version": "1.0.0",
        "labels": [{
          "id": "missing-triggers",
          "name": "Invalid",
          "triggers": []
        }]
      }
      """
    When parsed by the configuration validator
    Then validation should fail
    And the error details must indicate "triggers" requires at least 1 item
```
