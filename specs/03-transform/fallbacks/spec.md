# Specification: 03.5 - Optional Semantics, Error Handling & Fallbacks

## 1. Functional Requirements

1. **Internal Optional Storage Standard**:
   - Variables within the execution environment are typed as `string | undefined`.
   - Distinct differentiation between:
     - **Set / Defined string** (e.g. `"prod"`).
     - **Set / Empty string** (e.g. `""`). An empty string is a valid user output.
     - **Unset / Cleared optional** (`undefined`). Indicates an extraction was not found or a transformation failed.
2. **Failure Propagation Across Chained Steps**:
   - If a step operates on a variable whose value is `undefined`, the step skips computation and its target variable remains `undefined`.
   - If a step fails during computation (regex compilation error, decoding error), its target variable optional is cleared (`undefined`).
3. **Stage 4 Action Resolution**:
   - In template interpolations (e.g. `{{$VAR}}`), a cleared optional (`undefined`) resolves to an empty string `""` without producing `"undefined"` or `"null"` literals on screen.
   - In action predicates (e.g. `($VAR == "prod")`), an `undefined` variable evaluates to `false` in string comparisons.
4. **Editor Debug Feedback**:
   - The UI Configuration Editor must display live previews of each step with explicit state badges:
     - `✓ Defined`: Displays string value with quotes.
     - `✓ Empty String`: Displays `[Empty String]` pill.
     - `⚠️ Cleared (undefined)`: Displays reason (e.g. "Decoding failed" or "Input variable undefined").

---

## 2. Configuration Schema (JSON)

```json
{
  "sourceVariable": "$ENV",
  "targetVariable": "$ENV_SAFE",
  "operation": "to-upper"
}
```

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
      | $DATA          | to-upper  | $RESULT        |
    When the transformation step executes
    Then variable "$RESULT" should not be defined

  Scenario: Empty string is preserved through transformations
    Given a variable "$DATA" with value ""
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | $DATA          | to-upper  | $RESULT        |
    When the transformation step executes
    Then variable "$RESULT" should equal ""
    And variable "$RESULT" should be defined

  Scenario: Stage 4 template handles cleared optional without rendering keyword
    Given a variable "$MISSING" that is undefined
    And a top banner action with text "Cluster: [{{$MISSING}}]"
    When the banner action resolves
    Then the rendered banner text should equal "Cluster: []"
    And the rendered text must not contain "undefined" or "null"
```
