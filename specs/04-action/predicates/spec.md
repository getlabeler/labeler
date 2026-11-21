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
   - Variable existence / truthiness: `$VAR` (true if defined and non-empty), `not $VAR`.
5. **Operator Precedence (without parentheses)**:
   1. Parentheses `(...)` (highest)
   2. Unary `not`
   3. Comparison operations (`==`, `!=`, `contains`)
   4. `and`
   5. `xor`
   6. `or` (lowest)
6. **Graceful Error Handling**: If a predicate contains a syntax error or references an unresolved variable, it must evaluate to `false` without crashing the extension.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "banner",
  "position": "top",
  "color": "#D32F2F",
  "content": "ALERT: SENSITIVE ACCESS ($ROLE)",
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
      | Type        | Predicate            | Text              |
      | tab_title   |                      | [STAGING]         |
      | page_border | $ROLE == 'admin'     | Red Border        |
    When the actions are evaluated
    Then the "tab_title" action must execute
    And the "page_border" action must be skipped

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
      | true  | false | true     |
      | false | true  | true     |
      | true  | true  | false    |
      | false | false | false    |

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
```
