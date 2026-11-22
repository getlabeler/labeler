# Specification: 03 - Transform Stage

## 1. Functional Requirements

1. **Multiplicity (`0:m`)**: A configuration may define zero or more transformations (`transformations` array). If 0 transformations are declared, execution advances directly to Step 4 (Action) with extracted variables unchanged.
2. **Linear Step List Execution Model**:
   - Transformations are defined as an ordered, flat list of sequential transformation steps.
   - Steps execute top-to-bottom. Step $N$ can consume variables produced or mutated by any prior step ($1 \dots N-1$).
3. **In-Place Mutation vs. New Variable Assignment**:
   - Each transformation step specifies a `sourceVariable` (required, e.g. `"$ENV"` or `"ENV"`).
   - If `targetVariable` is omitted or empty, the step **mutates** `sourceVariable` in-place.
   - If `targetVariable` is provided, the step leaves `sourceVariable` intact and assigns the transformed result to `targetVariable`.
4. **Supported Operations**:
   - **String Casing**: `to-upper`, `to-lower`, `capitalize`.
   - **Whitespace**: `trim`.
   - **Splitting & Substring**: `split-take`, `slice`, `truncate`.
   - **Find & Replace**: `replace`, `replace-all`, `regex-replace`.
   - **Decoding**: `url-decode`, `base64-decode`.
   - *(Extended / Dictionary)*: `lookup`.
5. **Internal Optional Storage Semantics (`undefined` vs. Empty `""`)**:
   - All user-defined variables are stored internally as optional (`string | undefined`).
   - If an operation fails, encounters invalid syntax, or operates on an unset variable, the optional is **cleared** (`undefined`).
   - Legitimate empty string outputs (e.g. `trim("   ")` or replacing all characters) produce `""` (defined empty string), distinct from `undefined` (cleared optional).
6. **In-Editor Live Transformation Debugger**:
   - The "Edit Configuration" and "Add New Configuration" views must provide live, real-time feedback for every transformation step.
   - Users can test transformations against the active browser tab context or provide custom sample input strings to inspect intermediate and final values.
   - Clear visual indicators differentiate between:
     - Defined values (e.g., `"PRODUCTION"`).
     - Empty strings (`""`).
     - Cleared optionals (`undefined`, with failure reason such as "Invalid Base64" or "Delimiter not found").
7. **Downstream Action Integration (Stage 4)**:
   - Transformed variables are passed to Stage 4 actions and evaluated in text templates and action predicates.
   - Template interpolation exclusively supports `{{$VAR_NAME}}` format (e.g., `{{$ENV_UPPER}}`).
   - Cleared optionals (`undefined`) interpolate to empty strings in visual templates and evaluate as falsy in rule predicates.

---

## 2. Configuration Schema (JSON)

```json
{
  "transformations": [
    {
      "id": "trans-1",
      "sourceVariable": "$RAW_URL",
      "targetVariable": "$CLEAN_PATH",
      "operation": "split-take",
      "splitDelimiter": "?",
      "splitSide": "left",
      "splitTake": 1
    },
    {
      "id": "trans-2",
      "sourceVariable": "$CLUSTER_ID",
      "operation": "to-upper"
    },
    {
      "id": "trans-3",
      "sourceVariable": "$AUTH_TOKEN",
      "targetVariable": "$DECODED_TOKEN",
      "operation": "base64-decode"
    }
  ]
}
```

### JSON Compatibility Contract
- `transformations` is optional and defaults to `[]`.
- Each step must contain:
  - `sourceVariable` (string, required): Variable name with or without leading `$` prefix.
  - `operation` (string, required): One of `"to-upper"`, `"to-lower"`, `"capitalize"`, `"trim"`, `"split-take"`, `"slice"`, `"truncate"`, `"replace"`, `"replace-all"`, `"regex-replace"`, `"url-decode"`, `"base64-decode"`, `"lookup"`.
- `targetVariable` (string, optional): If omitted or empty, `sourceVariable` is updated in-place.
- Operation-specific parameters:
  - `split-take`: `splitDelimiter` (string, default `"-"`), `splitSide` (`"left"` | `"right"`, default `"left"`), `splitTake` (integer $\ge 1$, default `1`).
  - `slice`: `sliceStart` (integer, default `0`), `sliceEnd` (integer, optional).
  - `truncate`: `truncateLength` (integer $\ge 1$, default `20`), `truncateSuffix` (string, default `"`...`"`).
  - `replace` / `replace-all`: `searchPattern` (string), `replacement` (string, default `""`).
  - `regex-replace`: `searchPattern` (regex string), `replacement` (string, default `""`), `regexFlags` (string, default `"g"`).
  - `lookup`: `map` (object with key-value string pairs), `default` (string, optional).

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @stage3
Feature: Linear Variable Transformation Engine
  As a rule author
  I want to apply sequential string operations to extracted variables
  So that actions and banners display refined and human-readable text

  Scenario: Zero transformations passes variables untouched
    Given an extracted variable "$CLUSTER" with value "alpha-cluster-01"
    And a configuration with 0 transformations
    When the transform stage executes
    Then variable "$CLUSTER" should equal "alpha-cluster-01"
    And the pipeline should advance immediately to the action stage

  Scenario: In-place mutation updates source variable
    Given an extracted variable "$ENV" with value "staging"
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | $ENV           | to-upper  |                |
    When the transform stage executes
    Then variable "$ENV" should equal "STAGING"

  Scenario: New target variable assignment preserves source variable
    Given an extracted variable "$RAW_SUBDOMAIN" with value "qa-west-01"
    And a transformation step:
      | sourceVariable | operation | targetVariable | splitDelimiter | splitTake | splitSide |
      | $RAW_SUBDOMAIN | split-take| $REGION        | -              | 1         | right     |
    When the transform stage executes
    Then variable "$RAW_SUBDOMAIN" should equal "qa-west-01"
    And variable "$REGION" should equal "01"

  Scenario: Sequential multi-step chaining across variables
    Given an extracted variable "$PATH" with value "/apps/billing/invoices"
    And transformation steps:
      | Step | sourceVariable | targetVariable | operation | splitDelimiter | splitTake | splitSide |
      | 1    | $PATH          | $SECTION       | split-take| /              | 1         | right     |
      | 2    | $SECTION       |                | to-upper  |                |           |           |
    When the transform stage executes
    Then variable "$PATH" should equal "/apps/billing/invoices"
    And variable "$SECTION" should equal "INVOICES"

  Scenario: Operation failure clears variable optional to undefined
    Given an extracted variable "$DATA" with value "invalid-base64-%%"
    And a transformation step:
      | sourceVariable | operation     | targetVariable |
      | $DATA          | base64-decode | $DECODED       |
    When the transform stage executes
    Then variable "$DECODED" should not be defined
    And variable "$DECODED" should not be an empty string

  Scenario: Valid empty string output is preserved and defined
    Given an extracted variable "$SPACES" with value "   "
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | $SPACES        | trim      | $TRIMMED       |
    When the transform stage executes
    Then variable "$TRIMMED" should equal ""
    And variable "$TRIMMED" should be defined
```
