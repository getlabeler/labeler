# Specification: 03.6 - Lookup Table Mapping

## 1. Functional Requirements

1. **Dictionary Translation**: The `lookup` operation compares the input value against the keys of `map` and outputs the value of the matching key.
2. **Case Handling**: Key matching is case-insensitive unless `caseSensitive` is `true`. When matching is case-insensitive and two keys differ only in case, the first key in `map` order wins.
3. **Catch-All Fallback**: If the input value does not match any key, the step outputs `default`. If no `default` is provided, the input value is output unchanged.
4. **Optional Safety**: If the input is `undefined`, the step outputs `undefined`. The `default` value is not applied, because an `undefined` input is a missing value, not an unmatched value. An input of `""` is a normal value: it matches a `""` key, or else receives `default`.

---

## 2. Configuration Schema (JSON)

```json
{
  "id": "t1",
  "operation": "lookup",
  "sourceVariable": "ENV_CODE",
  "targetVariable": "ENV_NAME",
  "map": {
    "dev": "Development",
    "stage": "Staging Preview",
    "prod": "Production (Live)"
  },
  "default": "Unknown Env"
}
```

### JSON Compatibility Contract
- `operation` must equal `"lookup"`.
- `map` (required) is a JSON object with string keys and string values.
- `default` (string) is optional.
- `caseSensitive` (boolean) is optional and defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @lookup
Feature: Lookup Table Dictionary Mapping
  As a rule creator
  I want dictionary mappings for extracted variables
  So that arbitrary IDs are translated into clear environment names

  Scenario Outline: Mapping environment codes to display names
    Given a variable "$ENV_CODE" with value "<input>"
    And a lookup step on "ENV_CODE" with default "Unknown Env" and map:
      | Key   | Value             |
      | dev   | Development       |
      | stage | Staging Preview   |
      | prod  | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_CODE" should equal "<expected>"

    Examples:
      | input | expected          |
      | dev   | Development       |
      | stage | Staging Preview   |
      | prod  | Production (Live) |
      | PROD  | Production (Live) |
      | qa    | Unknown Env       |

  Scenario: Case-sensitive lookup does not match a different case
    Given a variable "$ENV_CODE" with value "PROD"
    And a lookup step on "ENV_CODE" with caseSensitive true, default "Unknown Env" and map:
      | Key  | Value             |
      | prod | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_CODE" should equal "Unknown Env"

  Scenario: No match and no default keeps the original value
    Given a variable "$ENV_CODE" with value "qa"
    And a lookup step on "ENV_CODE" without a default and map:
      | Key  | Value             |
      | prod | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_CODE" should equal "qa"

  Scenario: Undefined input stays undefined
    Given a variable "$ENV_CODE" that is undefined
    And a lookup step on "ENV_CODE" with default "Unknown Env" and map:
      | Key  | Value             |
      | prod | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_CODE" should not be defined
```
