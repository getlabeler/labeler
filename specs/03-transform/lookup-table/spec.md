# Specification: 03.1 - Lookup Table Mapping

## 1. Functional Requirements
1. **Dictionary Translation**: Compares variable values against keys in a map and substitutes the corresponding display value.
2. **Case Handling**: Key lookups must be case-insensitive by default.
3. **Catch-All Fallback**: If the variable's value does not match any key, the `default` value is applied. If no default is provided, the original value is preserved.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "lookup",
  "map": {
    "dev": "Development",
    "stage": "Staging Preview",
    "prod": "Production (Live)"
  },
  "default": "Unknown Env"
}
```

### JSON Compatibility Contract
- `type` must equal `"lookup"`.
- `map` is a JSON object with string keys and string values.
- `default` is optional.

---

## 3. Acceptance Criteria & Validation

```gherkin
@mapper @lookup
Feature: Lookup Table Dictionary Mapping
  As a rule creator
  I want dictionary mappings for extracted variables
  So that arbitrary IDs are translated into clear environment names

  Scenario Outline: Mapping environment codes to display names
    Given a variable "$ENV_CODE" with value "<input>"
    And a lookup table:
      | Key      | Value            |
      | dev      | Development      |
      | stage    | Staging Preview  |
      | prod     | Production (Live)|
      | *        | Unknown Env      |
    When the lookup table mapping is applied to "$ENV_CODE"
    Then the variable "$ENV_CODE" should equal "<expected>"

    Examples:
      | input | expected         |
      | dev   | Development      |
      | stage | Staging Preview  |
      | prod  | Production (Live)|
      | qa    | Unknown Env      |
```
