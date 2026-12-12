# Specification: 03.5 - Optional Semantics, Coalesce & Fallbacks

## 1. Functional Requirements

1. **Internal Optional Storage Standard**:
   - Variables within the execution environment hold either a string or `undefined`.
   - The engine keeps three states distinct:
     - **Set / Defined string** (e.g. `"prod"`).
     - **Set / Empty string** (`""`). An empty string is a valid user output.
     - **Unset / Cleared optional** (`undefined`). Indicates that an extraction was not found, that no step produced the variable, or that a transformation failed.
2. **Failure Propagation Across Chained Steps**:
   - If a step reads a variable whose value is `undefined`, the step skips computation and its output is `undefined`. The exceptions are:
     - `lookup` with a `default`, which outputs its `default` (see `lookup-table/spec.md`).
     - `coalesce`, which checks `others` in order for the first available fallback value (rule 3).
   - When a step has a `targetVariable`, the target is always overwritten with the step's output (including `undefined`), replacing any value it held before.
   - If a step fails during computation (regex compilation error, decoding error), its output is cleared (`undefined`).
3. **Multi-Source Fallback (`coalesce` Operation)**:
   - Because each extraction in Stage 2 writes to a unique `targetVariable`, `coalesce` combines fallback sources explicitly without clobbering earlier matches.
   - Evaluates the ordered candidate list `[sourceVariable, ...others]` from left to right:
     - When `skipEmpty` is `false` (default): returns the first value that is not `undefined`. An empty string `""` counts as a defined value and stops the search.
     - When `skipEmpty` is `true`: skips both `undefined` and `""`, returning the first non-empty string.
     - If no candidate matches, outputs `undefined`.
   - Writes the result to `targetVariable` if provided, or updates `sourceVariable` in place if omitted.
4. **Stage 4 Action Resolution**:
   - In template interpolations (e.g. `{{$VAR}}`), a cleared optional (`undefined`) resolves to an empty string `""` without producing `"undefined"` or `"null"` literals on screen.
   - In action predicates, an `undefined` variable is equal to no string: `$VAR == "prod"` is false and `$VAR != "prod"` is true. `defined $VAR` tells a missing value from an empty value. See `specs/04-action/predicates/spec.md` rule 5.
5. **Editor Debug Feedback**:
   - The Add Configuration View and the Edit Configuration View must display live previews of each step with explicit state badges:
     - `✓ Defined`: Displays string value with quotes.
     - `✓ Empty String`: Displays `[Empty String]` pill.
     - `⚠️ Cleared (undefined)`: Displays reason (e.g. "Invalid Base64" or "Input variable undefined").

---

## 2. Configuration Schema (JSON)

```json
{
  "transformations": [
    {
      "id": "t1",
      "operation": "coalesce",
      "sourceVariable": "SESSION_EMAIL",
      "others": ["LOCAL_EMAIL", "FALLBACK_EMAIL"],
      "targetVariable": "EMAIL",
      "skipEmpty": false
    }
  ]
}
```

### JSON Compatibility Contract
- `operation` must be `"coalesce"`.
- `id` (non-blank string `/\S/`), `sourceVariable` (`VariableName`), and `others` (non-empty array of `VariableName`, `minItems: 1`) are required.
- `targetVariable` (`VariableName`) is optional; if omitted, `sourceVariable` is updated in place.
- `skipEmpty` (boolean) is optional and defaults to `false` (`""` counts as a defined value).

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @fallbacks @optionals
Feature: Optional Variable Semantics, Coalesce, and Error Resilience
  As a rule creator
  I want clean differentiation between empty strings and missing data and explicit fallback across sources
  So that failed operations gracefully degrade and fallback sources compose reliably

  Scenario: Chained transformation skips execution when input is undefined
    Given a variable "$DATA" that is undefined
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | DATA           | to-upper  | RESULT         |
    When the transformation step is executed
    Then variable "$RESULT" should not be defined

  Scenario: Undefined input clears a target that already had a value
    Given a variable "$DATA" that is undefined
    And a variable "$RESULT" with value "old"
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | DATA           | to-upper  | RESULT         |
    When the transformation step is executed
    Then variable "$RESULT" should not be defined

  Scenario: Empty string is preserved through transformations
    Given a variable "$DATA" with value ""
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | DATA           | to-upper  | RESULT         |
    When the transformation step is executed
    Then variable "$RESULT" should equal ""
    And variable "$RESULT" should be defined

  Scenario: Coalesce selects first defined variable across multiple sources
    Given variable "$SESSION_EMAIL" is undefined
    And variable "$LOCAL_EMAIL" equals "ops@example.com"
    And a coalesce transformation with sourceVariable "SESSION_EMAIL", others ["LOCAL_EMAIL"], and targetVariable "EMAIL"
    When the transformation step is executed
    Then variable "$EMAIL" should equal "ops@example.com"

  Scenario: Coalesce preserves empty string by default (skipEmpty false)
    Given variable "$PRIMARY" equals ""
    And variable "$SECONDARY" equals "fallback"
    And a coalesce transformation with sourceVariable "PRIMARY", others ["SECONDARY"], and targetVariable "RESULT"
    When the transformation step is executed
    Then variable "$RESULT" should equal ""
    And variable "$RESULT" should be defined

  Scenario: Coalesce skips empty string when skipEmpty is true
    Given variable "$PRIMARY" equals ""
    And variable "$SECONDARY" equals "fallback"
    And a coalesce transformation with sourceVariable "PRIMARY", others ["SECONDARY"], targetVariable "RESULT", and skipEmpty true
    When the transformation step is executed
    Then variable "$RESULT" should equal "fallback"

  Scenario: Coalesce outputs undefined when all candidates are missing
    Given variable "$PRIMARY" is undefined
    And variable "$SECONDARY" is undefined
    And a coalesce transformation with sourceVariable "PRIMARY", others ["SECONDARY"], and targetVariable "RESULT"
    When the transformation step is executed
    Then variable "$RESULT" should not be defined

  Scenario: Stage 4 template handles cleared optional without rendering keyword
    Given a variable "$MISSING" that is undefined
    And a top banner action with text "Cluster: [{{$MISSING}}]"
    When the banner action resolves
    Then the rendered banner text should equal "Cluster: []"
    And the rendered text must not contain "undefined" or "null"
```
