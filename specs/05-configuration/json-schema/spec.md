# Specification: 05.1 - JSON Schema & Version Migrations

## 1. Functional Requirements
1. **User-Provided Name**: Every configuration within the JSON must include a user-provided, non-empty `name` string to identify and manage the configuration.
2. **Schema Validation**: All configuration payloads (from storage, file imports, or remote Git sync) must validate against the official JSON Schema.
3. **Cardinality Verification**:
   - `triggers`: Array with at least 1 item (`minItems: 1`).
   - `extractions`: Array with 0 or more items (defaults to `[]`).
   - `transformations`: Array with 0 or more items (defaults to `[]`).
   - `actions`: Array with 0 or more items (defaults to `[]`).
4. **Backwards Compatibility**:
   - Both `configurations` and `labels` array keys are supported at the root level.
   - Unknown properties in imported JSON must be ignored rather than triggering fatal failures.

---

## 2. Configuration Schema (JSON Schema)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://getlabeler.com/schemas/v1/config.schema.json",
  "title": "LabelerConfiguration",
  "type": "object",
  "required": ["version"],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+$"
    },
    "metadata": {
      "type": "object",
      "properties": {
        "name": { "type": "string", "description": "Optional name for this configuration bundle" },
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
    "configurations": {
      "type": "array",
      "description": "List of user-defined configurations",
      "items": {
        "type": "object",
        "required": ["id", "name", "triggers"],
        "properties": {
          "id": { "type": "string", "description": "Unique identifier for this configuration" },
          "name": {
            "type": "string",
            "minLength": 1,
            "description": "User-provided human-readable name for the configuration"
          },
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
                "caseSensitive": { "type": "boolean" },
                "includeApex": { "type": "boolean", "default": false }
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
                "targetVariable": { "type": "string", "pattern": "^[a-zA-Z][a-zA-Z0-9_]*$" },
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
              "required": ["id", "operation", "sourceVariable"],
              "properties": {
                "id": { "type": "string", "minLength": 1 },
                "operation": {
                  "type": "string",
                  "enum": ["to-upper", "to-lower", "capitalize", "trim", "split-take", "slice", "truncate", "replace", "replace-all", "regex-replace", "url-decode", "base64-decode", "lookup"]
                },
                "sourceVariable": { "type": "string", "pattern": "^[a-zA-Z][a-zA-Z0-9_]*$" },
                "targetVariable": { "type": "string", "pattern": "^[a-zA-Z][a-zA-Z0-9_]*$" },
                "delimiter": { "type": "string", "minLength": 1, "default": "-" },
                "side": { "type": "string", "enum": ["left", "right"], "default": "left" },
                "count": { "type": "integer", "minimum": 1, "default": 1 },
                "start": { "type": "integer", "default": 0 },
                "end": { "type": "integer" },
                "length": { "type": "integer", "minimum": 1, "default": 20 },
                "suffix": { "type": "string", "default": "..." },
                "search": { "type": "string" },
                "pattern": { "type": "string" },
                "replacement": { "type": "string", "default": "" },
                "flags": { "type": "string", "pattern": "^[gimsu]*$", "default": "g" },
                "map": { "type": "object", "additionalProperties": { "type": "string" } },
                "default": { "type": "string" },
                "caseSensitive": { "type": "boolean", "default": false },
                "plusAsSpace": { "type": "boolean", "default": false }
              },
              "allOf": [
                { "if": { "properties": { "operation": { "enum": ["to-upper", "to-lower", "capitalize", "trim", "base64-decode"] } } },
                  "then": { "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable"] } } },
                { "if": { "properties": { "operation": { "const": "url-decode" } } },
                  "then": { "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "plusAsSpace"] } } },
                { "if": { "properties": { "operation": { "const": "split-take" } } },
                  "then": { "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "delimiter", "side", "count"] } } },
                { "if": { "properties": { "operation": { "const": "slice" } } },
                  "then": { "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "start", "end"] } } },
                { "if": { "properties": { "operation": { "const": "truncate" } } },
                  "then": { "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "length", "suffix"] } } },
                { "if": { "properties": { "operation": { "enum": ["replace", "replace-all"] } } },
                  "then": { "required": ["search"], "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "search", "replacement"] } } },
                { "if": { "properties": { "operation": { "const": "regex-replace" } } },
                  "then": { "required": ["pattern"], "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "pattern", "replacement", "flags"] } } },
                { "if": { "properties": { "operation": { "const": "lookup" } } },
                  "then": { "required": ["map"], "propertyNames": { "enum": ["id", "operation", "sourceVariable", "targetVariable", "map", "default", "caseSensitive"] } } }
              ]
            }
          },
          "actions": {
            "type": "array",
            "default": [],
            "items": {
              "type": "object",
              "required": ["type"],
              "properties": {
                "type": { "type": "string", "enum": ["banner", "tab_title", "page_border", "corner_badge", "diagonal_banner"] },
                "position": { "type": "string", "enum": ["top", "bottom"] },
                "color": { "type": "string" },
                "content": { "type": "string" },
                "opacity": { "type": "number", "minimum": 0, "maximum": 1 },
                "mode": { "type": "string", "enum": ["prefix", "suffix", "replace"] },
                "text": { "type": "string" },
                "width": { "type": "string" },
                "corner": { "type": "string", "enum": ["top-left", "top-right", "bottom-left", "bottom-right"] },
                "textColor": { "type": "string" },
                "textFont": { "type": "string" },
                "textSize": { "type": "string" },
                "height": { "type": ["string", "number"], "description": "px length; a bare number means px" },
                "angle": { "type": "number", "description": "diagonal_banner only: degrees, 0-90 (clamped at render time), default 45" },
                "distanceFromCorner": { "type": ["string", "number"], "description": "diagonal_banner only: px length >= 0, default 48px" },
                "predicate": {
                  "type": "string",
                  "description": "Optional boolean logic predicate (supports and, or, xor, not, and parentheses)"
                }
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
Feature: JSON Schema Validation & User-Provided Names
  As the configuration system
  I want strict JSON Schema validation enforcing user-provided configuration names
  So that configurations are cleanly identified and valid

  Scenario: Validate conforming configuration with user-provided name
    Given a configuration JSON payload with name "Production Database Guard" and 1 trigger
    When parsed by the configuration validator
    Then validation should succeed without errors
    And the parsed object should preserve the name "Production Database Guard"

  Scenario: Reject configuration missing user-provided name
    Given a configuration JSON payload missing the "name" property:
      """
      {
        "version": "1.0.0",
        "configurations": [{
          "id": "unnamed-rule",
          "triggers": [{ "type": "domain", "pattern": "app.com" }]
        }]
      }
      """
    When parsed by the configuration validator
    Then validation should fail
    And the error details must pinpoint the missing "name" field

  Scenario: Reject configuration with empty string name
    Given a configuration JSON payload with an empty string name `""`:
      """
      {
        "version": "1.0.0",
        "configurations": [{
          "id": "empty-name-rule",
          "name": "",
          "triggers": [{ "type": "domain", "pattern": "app.com" }]
        }]
      }
      """
    When parsed by the configuration validator
    Then validation should fail
    And the error details must indicate that "name" cannot be empty
```
