# Specification: 03.6 - Lookup Table Mapping

## 1. Functional Requirements

1. **Dictionary Translation**: The `lookup` operation compares the input value against the keys of `map` and outputs the value of the matching key.
2. **Case Handling**: Key matching is case-insensitive unless `caseSensitive` is `true`. When matching is case-insensitive and two keys differ only in case, the first key in `map` order wins.
3. **Catch-All Fallback**: If the input value does not match any key, the step outputs `default`. If no `default` is provided, the input value is output unchanged.
4. **Missing Input**: If the input is `undefined`, the step outputs `default`. If no `default` is provided, the step outputs `undefined`. A `default` is a value that the user selects, so this rule does not store a missing value as `""`. When the step writes to a `targetVariable`, the source variable stays `undefined`, so later checks can still tell a missing value from an empty value.
5. **Empty Input**: An input of `""` is a normal value. It matches a `""` key, or else receives `default`.
6. **Safe Default for Environment Labels**: When a lookup decides which environment a page belongs to, list only the lower environments in `map` and set `default` to the production name. A missing or unknown value then receives the strongest cue. This fails in the safe direction: a lower environment can look like production, but production never looks like a lower environment.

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

  Scenario: Undefined input receives the default
    Given a variable "$ENV_CODE" that is undefined
    And a lookup step from "ENV_CODE" to "ENV_NAME" with default "Unknown Env" and map:
      | Key  | Value             |
      | prod | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_NAME" should equal "Unknown Env"
    And variable "$ENV_CODE" should not be defined

  Scenario: Undefined input without a default stays undefined
    Given a variable "$ENV_CODE" that is undefined
    And a lookup step on "ENV_CODE" without a default and map:
      | Key  | Value             |
      | prod | Production (Live) |
    When the transformation step is executed
    Then variable "$ENV_CODE" should not be defined

  # Worked example: lower environments use a subdomain, production uses the apex domain.
  Scenario Outline: Apex and unknown subdomains receive the production cue
    Given a configuration with a host trigger "example.com" with includeSubdomains true
    And a subdomain extraction at index 1 into "ENV_CODE" without defaultValue
    And a lookup step from "ENV_CODE" to "ENV" with default "PROD" and map:
      | Key     | Value   |
      | dev     | DEV     |
      | qa      | QA      |
      | staging | STAGING |
    And an action "banner" with text "{{$ENV}} environment" and predicate "$ENV != 'PROD'"
    And an action "page-border" with color "#B71C1C" and predicate "$ENV == 'PROD'"
    When the user opens "<url>"
    Then variable "$ENV" should equal "<env>"
    And the active indicator should be "<indicator>"

    Examples:
      | url                       | env  | indicator   |
      | https://dev.example.com   | DEV  | banner      |
      | https://example.com       | PROD | page-border |
      | https://www.example.com   | PROD | page-border |
      | https://admin.example.com | PROD | page-border |
```
