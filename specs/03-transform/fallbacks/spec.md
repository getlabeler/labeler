# Specification: 03.5 - Optional Semantics, Error Handling & Fallbacks

## 1. Functional Requirements

1. **Internal Optional Storage Standard**:
   - Variables within the execution environment hold either a string or `undefined`.
   - The engine keeps three states distinct:
     - **Set / Defined string** (e.g. `"prod"`).
     - **Set / Empty string** (`""`). An empty string is a valid user output.
     - **Unset / Cleared optional** (`undefined`). Indicates that an extraction was not found, that no step produced the variable, or that a transformation failed.
2. **Failure Propagation Across Chained Steps**:
   - If a step reads a variable whose value is `undefined`, the step skips computation and its output is `undefined`. The only exception is a `lookup` step with a `default`, which outputs its `default` (see `lookup-table/spec.md`). When the step has a `targetVariable`, the target is set to `undefined`, replacing any value it held before.
   - If a step fails during computation (regex compilation error, decoding error), its output is cleared (`undefined`).
3. **Stage 4 Action Resolution**:
   - In template interpolations (e.g. `{{$VAR}}`), a cleared optional (`undefined`) resolves to an empty string `""` without producing `"undefined"` or `"null"` literals on screen.
   - In action predicates, an `undefined` variable is equal to no string: `$VAR == "prod"` is false and `$VAR != "prod"` is true. `defined $VAR` tells a missing value from an empty value. See `specs/04-action/predicates/spec.md` rule 5.
4. **Editor Debug Feedback**:
   - The Add Configuration View and the Edit Configuration View must display live previews of each step with explicit state badges:
     - `✓ Defined`: Displays string value with quotes.
     - `✓ Empty String`: Displays `[Empty String]` pill.
     - `⚠️ Cleared (undefined)`: Displays reason (e.g. "Invalid Base64" or "Input variable undefined").

---

## 2. Configuration Schema (JSON)

```json
{
  "id": "t1",
  "operation": "to-upper",
  "sourceVariable": "ENV",
  "targetVariable": "ENV_SAFE"
}
```

### JSON Compatibility Contract
- This specification adds no fields. It defines how every operation treats `undefined` and `""`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @fallbacks @optionals
Feature: Optional Variable Semantics and Error Resilience
  As a rule creator
  I want clean differentiation between empty strings and missing data
  So that failed operations gracefully degrade without leaking undefined strings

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

  Scenario: Stage 4 template handles cleared optional without rendering keyword
    Given a variable "$MISSING" that is undefined
    And a top banner action with text "Cluster: [{{$MISSING}}]"
    When the banner action resolves
    Then the rendered banner text should equal "Cluster: []"
    And the rendered text must not contain "undefined" or "null"
```
