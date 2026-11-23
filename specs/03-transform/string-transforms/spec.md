# Specification: 03.1 - String Casing & Whitespace Transformations

## 1. Functional Requirements

1. **Operations**:
   - `to-upper`: Converts all characters in the string to uppercase (`prod` $\rightarrow$ `PROD`).
   - `to-lower`: Converts all characters in the string to lowercase (`STAGING` $\rightarrow$ `staging`).
   - `capitalize`: Converts the first character to uppercase and all subsequent characters to lowercase (`billing` $\rightarrow$ `Billing`). The first character is the first user-perceived character (see rule 2).
   - `trim`: Removes all leading and trailing Unicode whitespace, including the non-breaking space (U+00A0) and line breaks.
2. **Unicode Rules**:
   - Casing uses the Unicode default case mappings and does not depend on the user's locale. For example, `i` always becomes `I`, also for a Turkish locale.
   - A character is a user-perceived character (a Unicode extended grapheme cluster), so an emoji or a letter with a combining accent counts as one character.
3. **Parameters**: None.
4. **Empty String Handling**:
   - Operating on an empty string `""` returns `""` (defined empty string). It does **not** clear the optional.
   - Trimming whitespace from a whitespace-only string (e.g. `"   "`) returns `""` (defined empty string).
5. **Optional Safety**:
   - If the input variable is `undefined`, the operation does not execute, and the step's output is `undefined`.

---

## 2. Configuration Schema (JSON)

```json
{
  "id": "t1",
  "operation": "to-upper",
  "sourceVariable": "APP_NAME",
  "targetVariable": "NORMALIZED_NAME"
}
```

### JSON Compatibility Contract
- `operation` must be one of `"to-upper"`, `"to-lower"`, `"capitalize"`, or `"trim"`.
- These operations take no parameters.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @casing
Feature: String Casing and Whitespace Transformations
  As a rule creator
  I want to format text casing and trim unnecessary spaces
  So that visual banners render uniformly

  Scenario Outline: Applying casing and trimming operations
    Given a variable "$INPUT" with value <rawInput>
    And a transformation step with operation "<operation>"
    When the transformation step is executed
    Then the result should equal <expectedOutput>
    And the result should be defined

    # Values are quoted because Gherkin strips leading and trailing spaces from table cells.
    # \u00A0 in a value is the non-breaking space character.
    Examples:
      | operation  | rawInput       | expectedOutput |
      | to-upper   | "test-cluster" | "TEST-CLUSTER" |
      | to-lower   | "PROD_WEST"    | "prod_west"    |
      | capitalize | "billing"      | "Billing"      |
      | capitalize | "BILLING"      | "Billing"      |
      | trim       | "  staging  "  | "staging"      |
      | trim       | "   "          | ""             |
      | to-upper   | ""             | ""             |
      | to-upper   | "istanbul"     | "ISTANBUL"     |
      | trim       | "\u00A0prod\u00A0" | "prod"   |
      | capitalize | "éLAN"         | "Élan"         |

  Scenario: Undefined variable preserves cleared optional
    Given a variable "$INPUT" that is undefined
    And a transformation step with operation "to-upper"
    When the transformation step is executed
    Then the result should not be defined
```
