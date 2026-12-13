# Specification: 03 - Transform Stage

## 1. Functional Requirements

1. **Multiplicity (`0:m`)**: A configuration may define zero or more transformation steps (`transformations` array). If 0 steps are declared, execution advances directly to Step 4 (Action) with extracted variables unchanged.
2. **Linear Step List Execution Model**:
   - `transformations` is an ordered, flat list of steps. Each step performs exactly **one** operation.
   - Steps execute top-to-bottom in array order. Step $N$ can consume variables produced or mutated by any prior step ($1 \dots N-1$).
   - A step that reads a variable which no extraction and no prior step has produced receives `undefined` (see Section 5 and `fallbacks/spec.md`).
3. **Variable Names**:
   - `sourceVariable` and `targetVariable` hold a bare variable name without the `$` prefix (e.g. `"ENV"`), using the same rule as extraction targets: `^[a-zA-Z][a-zA-Z0-9_]*$`.
   - The `$` prefix appears only in the UI and in templates (`{{$ENV}}`).
4. **In-Place Mutation vs. New Variable Assignment**:
   - Each step names a `sourceVariable` (required).
   - If `targetVariable` is omitted, the step **mutates** `sourceVariable` in-place.
   - If `targetVariable` is provided, the step leaves `sourceVariable` intact and writes the result to `targetVariable`, replacing any value that variable held before.
5. **Supported Operations** (one per step, selected by `operation`):
   - **String Casing**: `to-upper`, `to-lower`, `capitalize` (`string-transforms/spec.md`).
   - **Whitespace**: `trim` (`string-transforms/spec.md`).
   - **Splitting & Substring**: `split-take`, `slice`, `truncate` (`split-substring/spec.md`).
   - **Find & Replace**: `replace`, `replace-all`, `regex-replace` (`find-replace/spec.md`).
   - **Decoding**: `url-decode`, `base64-decode` (`decoding/spec.md`).
   - **Dictionary**: `lookup` (`lookup-table/spec.md`).
   - **Fallback / Coalesce**: `coalesce` (`fallbacks/spec.md`).
6. **Internal Optional Storage Semantics (`undefined` vs. Empty `""`)**:
   - All user-defined variables are stored internally as optional (a string, or `undefined`).
   - If an operation fails or operates on an `undefined` input, the step's output is **cleared** (`undefined`). The exceptions are `lookup` with a `default` (which outputs its `default` for an `undefined` input) and `coalesce` (which falls through to `others`).
   - An empty string input is a valid value. Unless an operation spec says otherwise, an operation on `""` produces `""`.
   - Legitimate empty string outputs (e.g. `trim` of `"   "`, or replacing all characters) produce `""` (defined empty string), distinct from `undefined` (cleared optional).
7. **In-Editor Live Transformation Debugger**:
   - The Add Configuration View and the Edit Configuration View must provide live, real-time feedback for every transformation step.
   - Users can test transformations against the active browser tab context or provide custom sample input strings to inspect intermediate and final values.
   - Clear visual indicators differentiate between:
     - Defined values (e.g., `"PRODUCTION"`).
     - Empty strings (`""`).
     - Cleared optionals (`undefined`, with a failure reason such as "Invalid Base64" or "Input variable undefined").
8. **Downstream Action Integration (Stage 4)**:
   - Transformed variables are passed to Stage 4 actions and evaluated in text templates and action predicates.
   - Template interpolation exclusively supports `{{$VAR_NAME}}` format (e.g., `{{$ENV_UPPER}}`).
   - Cleared optionals (`undefined`) interpolate to empty strings in visual templates. In predicates, they follow `specs/04-action/predicates/spec.md` rule 5: equal to no string, so `==` is false and `!=` is true.

---

## 2. Configuration Schema (JSON)

```json
{
  "transformations": [
    {
      "id": "t1",
      "operation": "split-take",
      "sourceVariable": "RAW_SUBDOMAIN",
      "targetVariable": "REGION",
      "delimiter": "-",
      "side": "right",
      "count": 1
    },
    {
      "id": "t2",
      "operation": "to-upper",
      "sourceVariable": "REGION"
    },
    {
      "id": "t3",
      "operation": "lookup",
      "sourceVariable": "REGION",
      "targetVariable": "REGION_NAME",
      "map": { "WEST": "US West", "EAST": "US East" },
      "default": "Unknown Region"
    },
    {
      "id": "t4",
      "operation": "base64-decode",
      "sourceVariable": "AUTH_TOKEN",
      "targetVariable": "DECODED_TOKEN"
    },
    {
      "id": "t5",
      "operation": "coalesce",
      "sourceVariable": "SESSION_EMAIL",
      "others": ["LOCAL_EMAIL"],
      "targetVariable": "EMAIL",
      "skipEmpty": false
    }
  ]
}
```

### JSON Compatibility Contract
- `transformations` is optional and defaults to `[]`.
- Each step is a strict object discriminated by `operation`. Every step contains:
  - `id` (non-blank string `/\S/`, required): Unique within the configuration (Layer 2 error on duplicates). Stable key for reordering and for the debugger.
  - `operation` (string, required): One of `"to-upper"`, `"to-lower"`, `"capitalize"`, `"trim"`, `"split-take"`, `"slice"`, `"truncate"`, `"replace"`, `"replace-all"`, `"regex-replace"`, `"url-decode"`, `"base64-decode"`, `"lookup"`, `"coalesce"`.
  - `sourceVariable` (string, required): Bare variable name, `^[a-zA-Z][a-zA-Z0-9_]*$`. Referencing an undeclared `sourceVariable` emits a Layer 2 warning.
  - `targetVariable` (string, optional): Bare variable name, `^[a-zA-Z][a-zA-Z0-9_]*$`. If omitted, `sourceVariable` is updated in-place. An empty string is not valid.
- Operation-specific parameters (a step may only contain the parameters of its own operation):

| `operation` | Parameters |
|---|---|
| `to-upper`, `to-lower`, `capitalize`, `trim` | none |
| `split-take` | `delimiter` (string, non-empty, default `"-"`), `side` (`"left"` \| `"right"`, default `"left"`), `count` (integer $\ge 1$, default `1`) |
| `slice` | `start` (integer, default `0`), `end` (integer, optional) |
| `truncate` | `length` (integer $\ge 1$, default `20`), `suffix` (string, default `"..."`) |
| `replace`, `replace-all` | `search` (string, required), `replacement` (string, default `""`) |
| `regex-replace` | `pattern` (string, required, RE2-validated in Layer 2), `replacement` (string, default `""`), `flags` (`/^[gimsu]*$/`, default `"g"`; duplicate flags rejected in Layer 2) |
| `url-decode` | `plusAsSpace` (boolean, default `false`) |
| `base64-decode` | none |
| `lookup` | `map` (object of string keys to string values, required), `default` (string, optional), `caseSensitive` (boolean, default `false`) |
| `coalesce` | `others` (non-empty array of `VariableName`, `minItems: 1`, required), `skipEmpty` (boolean, default `false`) |

- A step with an unknown `operation`, a missing required field, a parameter of another operation, or a value outside the stated range fails schema validation.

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

  Scenario: In-place mutation updates source variable
    Given an extracted variable "$ENV" with value "staging"
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | ENV            | to-upper  |                |
    When the transform stage executes
    Then variable "$ENV" should equal "STAGING"

  Scenario: New target variable assignment preserves source variable
    Given an extracted variable "$RAW_SUBDOMAIN" with value "qa-west-01"
    And a transformation step:
      | sourceVariable | operation  | targetVariable | delimiter | count | side  |
      | RAW_SUBDOMAIN  | split-take | REGION         | -         | 1     | right |
    When the transform stage executes
    Then variable "$RAW_SUBDOMAIN" should equal "qa-west-01"
    And variable "$REGION" should equal "01"

  Scenario: Target variable is overwritten by the step result
    Given an extracted variable "$ENV" with value "prod"
    And an extracted variable "$LABEL" with value "old"
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | ENV            | to-upper  | LABEL          |
    When the transform stage executes
    Then variable "$LABEL" should equal "PROD"

  Scenario: Sequential multi-step chaining across variables
    Given an extracted variable "$PATH" with value "/apps/billing/invoices"
    And transformation steps:
      | Step | sourceVariable | targetVariable | operation  | delimiter | count | side  |
      | 1    | PATH           | SECTION        | split-take | /         | 1     | right |
      | 2    | SECTION        |                | to-upper   |           |       |       |
    When the transform stage executes
    Then variable "$PATH" should equal "/apps/billing/invoices"
    And variable "$SECTION" should equal "INVOICES"

  Scenario: Operation failure clears variable optional to undefined
    Given an extracted variable "$DATA" with value "invalid-base64-%%"
    And a transformation step:
      | sourceVariable | operation     | targetVariable |
      | DATA           | base64-decode | DECODED        |
    When the transform stage executes
    Then variable "$DECODED" should not be defined
    And variable "$DECODED" should not be an empty string

  Scenario: Valid empty string output is preserved and defined
    Given an extracted variable "$SPACES" with value "   "
    And a transformation step:
      | sourceVariable | operation | targetVariable |
      | SPACES         | trim      | TRIMMED        |
    When the transform stage executes
    Then variable "$TRIMMED" should equal ""
    And variable "$TRIMMED" should be defined

  Scenario: A step with a parameter of another operation is rejected
    Given a configuration JSON with a transformation step:
      """
      { "id": "t1", "operation": "to-upper", "sourceVariable": "ENV", "delimiter": "-" }
      """
    When the configuration is validated
    Then validation should fail
```
