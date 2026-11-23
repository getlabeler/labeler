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
7. **Graceful Error Handling**: A predicate evaluates to `false`, without crashing the extension, in only two cases:
   - It contains a syntax error.
   - It refers to an **undeclared** variable: a name that is not the `targetVariable` of any extraction or transformation step in the same configuration (for example, the typo `$EVN`). The editor should show this as a configuration error.
   - A declared variable that holds `undefined` is not an error (see rule 5).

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
    Given a configuration that extracts "SUBDOMAIN_1" into "ENV_CODE" without defaultValue
    And the page URL is "https://example.com"
    When an action predicate "$ENV_CODE != 'dev'" is evaluated
    Then the predicate result must be true

  Scenario: An undeclared variable makes the predicate false
    Given a configuration whose extractions and transformations declare only "ENV"
    When an action predicate "$EVN != 'dev'" is evaluated
    Then the predicate result must be false
    And the configuration editor must report "$EVN" as an undeclared variable
```
