# Specification: 03.1 - String Casing & Whitespace Transformations

## 1. Functional Requirements

1. **Operations**:
   - `to-upper`: Converts all characters in the string to uppercase (`prod` $\rightarrow$ `PROD`).
   - `to-lower`: Converts all characters in the string to lowercase (`STAGING` $\rightarrow$ `staging`).
   - `capitalize`: Converts the initial character to uppercase and all subsequent characters to lowercase (`billing` $\rightarrow$ `Billing`).
   - `trim`: Removes all leading and trailing whitespace characters.
2. **Parameters**: None.
3. **Empty String Handling**:
   - Operating on an empty string `""` returns `""` (defined empty string). It does **not** clear the optional.
   - Trimming whitespace from a whitespace-only string (e.g. `"   "`) returns `""` (defined empty string).
4. **Optional Safety**:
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
    Examples:
      | operation  | rawInput       | expectedOutput |
      | to-upper   | "test-cluster" | "TEST-CLUSTER" |
      | to-lower   | "PROD_WEST"    | "prod_west"    |
      | capitalize | "billing"      | "Billing"      |
      | capitalize | "BILLING"      | "Billing"      |
      | trim       | "  staging  "  | "staging"      |
      | trim       | "   "          | ""             |
      | to-upper   | ""             | ""             |

  Scenario: Undefined variable preserves cleared optional
    Given a variable "$INPUT" that is undefined
    And a transformation step with operation "to-upper"
    When the transformation step is executed
    Then the result should not be defined
```
