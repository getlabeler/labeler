# Specification: 03.3 - Fallbacks & Default Values

## 1. Functional Requirements
1. **Fallback Resolution Hierarchy**: When an extracted variable evaluates to `null`, `undefined`, or `""`, the system resolves the value using this deterministic priority:
   - Operation default (e.g. lookup table `default`).
   - Extractor `defaultValue`.
   - Empty string `""` as absolute fallback.
2. **Template Safety**: An unresolved variable must never produce raw keywords like `"undefined"` or `"null"` in UI banners or tab titles.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractors": [
    {
      "targetVariable": "$TENANT",
      "source": "query",
      "key": "tenantId",
      "defaultValue": "General"
    }
  ],
  "mappers": [
    {
      "sourceVariable": "$TENANT",
      "operations": [
        {
          "type": "lookup",
          "map": {
            "acme": "Acme Corp"
          },
          "default": "Standard Tenant"
        }
      ]
    }
  ]
}
```

### JSON Compatibility Contract
- The `default` property in mappers and `defaultValue` in extractors are optional strings ensuring safe rendering.

---

## 3. Acceptance Criteria & Validation

```gherkin
@mapper @fallbacks
Feature: Mapper Fallback Handling
  As a rule creator
  I want deterministic fallbacks when variable values cannot be resolved
  So that UI banners never display ugly artifacts like "undefined" or broken templates

  Scenario: Unmatched lookup value with explicit default
    Given variable "$CLUSTER" has value "apac-south"
    And a lookup table without an entry for "apac-south" and default "Global"
    When the lookup mapper executes
    Then variable "$CLUSTER" should equal "Global"

  Scenario: Unresolved variable falls back gracefully in template interpolation
    Given variable "$MISSING_VAR" was not extracted and has no value
    When a UI banner template references "Tenant: $MISSING_VAR" with fallback "General"
    Then the resolved banner text should be "Tenant: General"
```
