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
  "extractions": [
    {
      "targetVariable": "$TENANT",
      "source": "query",
      "key": "tenantId",
      "defaultValue": "General"
    }
  ],
  "transformations": [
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
- The `default` property in operations and `defaultValue` in extractions are optional strings ensuring safe rendering.
- Legacy `"mappers"` array key is accepted as an alias for `"transformations"`.
- Legacy `"extractors"` array key is accepted as an alias for `"extractions"`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @fallbacks
Feature: Transformation Fallback Handling
  As a rule creator
  I want predictable fallback values for missing variables
  So that UI banners always render clean text without undefined artifacts

  Scenario: Use operation default when lookup key is missing
    Given variable "$TENANT" equals "unknown-corp"
    And a lookup transform with map {"acme": "Acme Corp"} and default "Standard Tenant"
    When the transform is applied
    Then the resolved value should be "Standard Tenant"

  Scenario: Use extractor defaultValue when query parameter is omitted
    Given an extractor for query parameter "tenantId" with defaultValue "General"
    When the active URL contains no "tenantId" parameter
    Then the extracted variable should be assigned "General"
```
