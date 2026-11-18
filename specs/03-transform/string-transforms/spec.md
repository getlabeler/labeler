# Specification: 03.2 - String Transformations

## 1. Functional Requirements
1. **String Formatting Actions**:
   - `uppercase`: Converts all characters to uppercase.
   - `lowercase`: Converts all characters to lowercase.
   - `capitalize`: Converts the first letter of each word to uppercase.
   - `trim`: Strips leading and trailing whitespace.
2. **Safety**: Formatting an empty string or undefined value must not trigger runtime exceptions.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "transform",
  "action": "uppercase"
}
```

### JSON Compatibility Contract
- `type` must equal `"transform"`.
- `action` must be one of `"uppercase"`, `"lowercase"`, `"capitalize"`, or `"trim"`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@mapper @transforms
Feature: String Transformations
  As a rule creator
  I want to format variable text strings
  So that banner text conforms to visual design guidelines

  Scenario Outline: Applying string transforms
    Given a variable "$RAW" with value "<rawInput>"
    When the transform "<action>" is applied
    Then the result in "$RAW" should be "<expectedOutput>"

    Examples:
      | action     | rawInput       | expectedOutput |
      | uppercase  | test-env       | TEST-ENV       |
      | lowercase  | PROD_EU        | prod_eu        |
      | capitalize | billing portal | Billing Portal |
      | trim       |   staging      | staging        |
```
