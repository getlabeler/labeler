# Specification: 04.5 - Action Predicates (Conditional Actions)

## 1. Functional Requirements
1. **Action-Level Gating**: Each action in a configuration can optionally define a `predicate`.
   - If the predicate evaluates to `true` (or if no predicate is specified), the action executes.
   - If the predicate evaluates to `false`, the action is skipped while other actions in the same configuration continue to evaluate independently.
2. **Supported Logical Operators**:
   - `and`: True if both left and right expressions are true.
   - `or`: True if at least one expression is true.
   - `xor`: True if exactly one expression is true (exclusive OR: `(A and not B) or (not A and B)`).
   - `not`: Inverts the boolean result of the following expression.
3. **Parentheses for Precedence**: Parentheses `(` and `)` must be supported at arbitrary nesting depths to explicitly group expressions and control evaluation order.
4. **Comparison Expressions**:
   - Equality / Inequality: `$VAR == "value"`, `$VAR != "value"`.
   - Substring match: `$VAR contains "value"`.
   - Truthiness: `$VAR` (true if defined and non-empty), `not $VAR`.
   - Existence: `defined $VAR` (true if the variable holds a string, including `""`), `not defined $VAR` (true only if the variable is `undefined`).
5. **Missing (`undefined`) Variables**: A variable that holds `undefined` is a normal operand. It is equal to no string. A missing variable never makes the whole predicate false on its own.

| Expression | `$V` = `"prod"` | `$V` = `""` | `$V` = `undefined` |
|---|---|---|---|
| `$V == 'prod'` | true | false | false |
| `$V != 'prod'` | false | true | true |
| `$V == ''` | false | true | false |
| `$V != ''` | true | false | true |
| `$V contains 'pr'` | true | false | false |
| `$V` | true | false | false |
| `defined $V` | true | true | false |

   - Use `$V == ''` to test for an empty value, and `not defined $V` to test for a missing value.
6. **Operator Precedence (without parentheses)**:
   1. Parentheses `(...)` (highest)
   2. Unary `not`
   3. Comparison operations (`==`, `!=`, `contains`) and `defined`
   4. `and`
   5. `xor`
   6. `or` (lowest)
7. **Graceful Error Handling & Validation Severity**: A predicate evaluates to `false`, without crashing the extension, in only two cases:
   - It contains a syntax error.
   - It refers to an **undeclared** variable: a name that is not an extraction `targetVariable` or a transformation output (`targetVariable ?? sourceVariable`) in the same configuration (for example, the typo `$EVN`).
   - A declared variable that holds `undefined` is not an error (see rule 5).
   - **Import vs. Editor**: In Layer 2 semantic validation, an invalid or undeclared predicate is a **warning** (not a blocking error) on full import and share paste—so an imported configuration still loads and its action card shows `skipped-invalid` / `Never shows` (`specs/06-user-interface/multiple-actions/spec.md`). The side panel editor **blocks saving** on predicate warnings so the author can fix them in place.
8. **Error Location**: A syntax error identifies the part of the predicate at fault, so that an editor can mark it:
   - `start`: the index of the first character of the token at fault (0-based, in UTF-16 code units).
   - `end`: the index after the last character of that token. For an unclosed string, `end` is the end of the predicate.
   - When the predicate ends too early, `start` and `end` are both the length of the predicate (an empty span at the end).
   - The message names the problem and the fix in plain words, for example `Use == to compare. A single = is not allowed.`, `Put text in quotes, for example 'prod'.` or `A ")" is missing.`. It does not contain a character number.
   - An undeclared variable is reported with the span of each occurrence of that variable.
9. **Action Outcome**: Each action of the applied configuration has exactly one outcome on a page. The outcome is computed with the same rules that decide if the action runs, and it never changes what runs. The checks run in this order:
   1. `skipped-disabled`: the action has `enabled: false`. The predicate is not evaluated.
   2. `skipped-invalid`: the predicate is not a string, has a syntax error, or uses an undeclared variable (rule 7). The outcome includes the problem (rule 8).
   3. `skipped-condition`: the predicate evaluates to false.
   4. `shown`: the predicate is omitted, empty, or evaluates to true.
10. **Explanation**: For an action with a valid predicate, the engine can return an explanation of the result:
    - **Trace**: a tree with the same shape as the parsed predicate. Each node holds its source text and its result (`true` or `false`). Each comparison, `defined` and truthiness node also holds, for each variable it reads, the variable name and its value state:
      - `value`: a non-empty string, with the string.
      - `empty`: the empty string `""`.
      - `missing`: `undefined`. A missing value is never shown as `""`.
    - Every node in the trace is evaluated, also the nodes that a short-circuit evaluation would skip. The root result is always equal to the result of rule 1.
    - **Deciding clause**: the one node that explains the result in a short sentence:
      - A comparison, `defined` or truthiness node decides by itself.
      - `not X`: the `not` node itself, with its own result. Its source text puts `X` in parentheses when `X` is a comparison or a join, for example `not ($URL contains 'test')`. The result of the deciding clause is then always equal to the result that the line shows.
      - `A and B`: when false, the deciding clause of the first operand (left to right) that is false. When true, the `and` node itself.
      - `A or B`: when true, the deciding clause of the first operand that is true. When false, the `or` node itself.
      - `A xor B`: the `xor` node itself.
    - The explanation needs only the variable values and the predicate. It reads nothing from the page.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "banner",
  "position": "top",
  "color": "#D32F2F",
  "text": "ALERT: SENSITIVE ACCESS ({{$ROLE}})",
  "predicate": "($ROLE == 'admin' and ($ENV == 'prod' xor not $DEBUG_MODE))"
}
```

### JSON Compatibility Contract
- `predicate` is an optional string property on any action object.
- If `predicate` is omitted or empty, the action is unconditional and always runs when the configuration matches.
- Variable tokens in predicates must begin with `$`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @predicate
Feature: Action Predicate Evaluation
  As a rule creator
  I want conditional predicates on actions using and, or, xor, not, and parentheses
  So that visual actions only appear when specific environment criteria are satisfied

  Scenario: Unconditional action runs alongside conditional action
    Given variable "$ROLE" equals "viewer"
    And a configuration with actions:
      | Type        | Predicate        | Text       |
      | browser-tab |                  | [STAGING]  |
      | page-border | $ROLE == 'admin' | Red Border |
    When the actions are evaluated
    Then the "browser-tab" action must execute
    And the "page-border" action must be skipped

  Scenario: Evaluating AND logic
    Given variable "$ENV" equals "prod"
    And variable "$ROLE" equals "admin"
    When an action predicate "($ENV == 'prod' and $ROLE == 'admin')" is evaluated
    Then the predicate result must be true

  Scenario: Evaluating OR logic
    Given variable "$CLUSTER" equals "us-east"
    And variable "$FALLBACK" equals "false"
    When an action predicate "($CLUSTER == 'eu-west' or $CLUSTER == 'us-east')" is evaluated
    Then the predicate result must be true

  Scenario Outline: Evaluating XOR (exclusive OR) logic
    Given variable "$A" equals "<valA>"
    And variable "$B" equals "<valB>"
    When an action predicate "($A == 'true' xor $B == 'true')" is evaluated
    Then the predicate result must be <expected>

    Examples:
      | valA  | valB  | expected |
      | true  | false              | true     |
      | false | true               | true     |
      | true  | true               | false    |
      | false | false              | false    |

  Scenario: Evaluating NOT logic with parentheses
    Given variable "$IS_MAINTENANCE" equals "true"
    When an action predicate "not ($IS_MAINTENANCE == 'true')" is evaluated
    Then the predicate result must be false

  Scenario: Complex nested expression with parentheses
    Given variable "$REGION" equals "us-east"
    And variable "$ROLE" equals "developer"
    And variable "$DEBUG" equals "false"
    When an action predicate "(($REGION == 'us-east' or $REGION == 'us-west') and (not ($ROLE == 'guest') xor $DEBUG == 'true'))" is evaluated
    Then the predicate result must be true

  Scenario Outline: Missing, empty and defined values are distinct
    Given variable "$V" is <state>
    When an action predicate "<predicate>" is evaluated
    Then the predicate result must be <expected>

    Examples:
      | state            | predicate          | expected |
      | equal to "prod"  | $V == 'prod'       | true     |
      | equal to ""      | $V == 'prod'       | false    |
      | undefined        | $V == 'prod'       | false    |
      | equal to "prod"  | $V != 'prod'       | false    |
      | equal to ""      | $V != 'prod'       | true     |
      | undefined        | $V != 'prod'       | true     |
      | equal to ""      | $V == ''           | true     |
      | undefined        | $V == ''           | false    |
      | equal to ""      | $V                 | false    |
      | undefined        | $V                 | false    |
      | equal to ""      | defined $V         | true     |
      | undefined        | defined $V         | false    |
      | undefined        | not defined $V     | true     |
      | undefined        | not ($V == 'prod') | true     |

  Scenario: A declared but missing variable does not fail the whole predicate
    Given a configuration with a subdomain extraction at index 1 into "ENV_CODE" without defaultValue
    And the page URL is "https://example.com"
    When an action predicate "$ENV_CODE != 'dev'" is evaluated
    Then the predicate result must be true

  Scenario: An undeclared variable makes the predicate false
    Given a configuration whose extractions and transformations declare only "ENV"
    When an action predicate "$EVN != 'dev'" is evaluated
    Then the predicate result must be false
    And the configuration editor must report "$EVN" as an undeclared variable
```

```gherkin
@action @predicate @explanation
Feature: Predicate error location, action outcome and explanation
  As a rule creator
  I want to see where a predicate is wrong and why an action did or did not run
  So that I can fix a condition without reading the console of the page

  Scenario Outline: A syntax error names the token at fault
    When the predicate "<predicate>" is checked
    Then the result must be a syntax error
    And the error span must be from <start> to <end>
    And the error message must not contain a character number

    Examples:
      | predicate               | start | end |
      | $ENV = 'prod'           | 5     | 6   |
      | $ENV == prod            | 8     | 12  |
      | $ENV == 'prod           | 8     | 13  |
      | ($ENV == 'prod'         | 15    | 15  |
      | $ENV == 'prod' and      | 18    | 18  |

  Scenario: Every occurrence of an undeclared variable is marked
    Given a configuration whose extractions and transformations declare only "ENV"
    When the predicate "$EVN == 'dev' or $EVN == 'qa'" is checked
    Then the result must be an undeclared variable error for "$EVN"
    And the error spans must be from 0 to 4 and from 17 to 21

  Scenario Outline: Each action has exactly one outcome
    Given variable "$ROLE" equals "viewer"
    And a configuration that declares "ROLE"
    And an action with enabled "<enabled>" and predicate "<predicate>"
    When the outcome of the action is computed
    Then the outcome must be "<outcome>"

    Examples:
      | enabled | predicate         | outcome           |
      | true    |                   | shown             |
      | true    | $ROLE == 'viewer' | shown             |
      | true    | $ROLE == 'admin'  | skipped-condition |
      | true    | $ROLE ==          | skipped-invalid   |
      | true    | $RLOE == 'viewer' | skipped-invalid   |
      | false   | $ROLE == 'viewer' | skipped-disabled  |
      | false   | $ROLE ==          | skipped-disabled  |

  Scenario: The deciding clause of a false "and" is its first false operand
    Given variable "$ENV" equals "prod"
    And variable "$ROLE" equals "viewer"
    When the explanation of "$ENV == 'prod' and $ROLE == 'admin'" is computed
    Then the result must be false
    And the deciding clause must be "$ROLE == 'admin'"
    And the deciding clause must show "$ROLE" with value state "value" and value "viewer"

  Scenario: The deciding clause of a true "or" is its first true operand
    Given variable "$ENV" equals "staging"
    When the explanation of "$ENV == 'prod' or $ENV == 'staging'" is computed
    Then the result must be true
    And the deciding clause must be "$ENV == 'staging'"

  Scenario: The deciding clause of "not" is the "not" node itself
    Given variable "$DEBUG" is undefined
    And a configuration that declares "DEBUG"
    When the explanation of "not defined $DEBUG" is computed
    Then the result must be true
    And the deciding clause must be "not defined $DEBUG"
    And the deciding clause must have the result true
    And the deciding clause must show "$DEBUG" with value state "missing"

  Scenario: A "not" around a comparison keeps its parentheses
    Given variable "$URL" equals "https://example.com/test"
    When the explanation of "not ($URL contains 'test')" is computed
    Then the result must be false
    And the deciding clause must be "not ($URL contains 'test')"

  Scenario: A missing value is explained as missing
    Given variable "$DEBUG" is undefined
    And a configuration that declares "DEBUG"
    When the explanation of "$DEBUG" is computed
    Then the result must be false
    And the deciding clause must show "$DEBUG" with value state "missing"

  Scenario: The trace evaluates the nodes that short-circuit evaluation skips
    Given variable "$ENV" equals "dev"
    And variable "$ROLE" equals "admin"
    When the explanation of "$ENV == 'prod' and $ROLE == 'admin'" is computed
    Then the trace node "$ROLE == 'admin'" must have the result true
    And the root result must be false
```
