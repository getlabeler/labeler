# Specification: 04 - Action Stage

## 1. Functional Requirements
1. **Multiplicity (`0:m`)**: A rule may define zero or more actions (`actions` array).
   - In production use, an active rule typically defines at least 1 action to produce visual output.
   - Declaring 0 actions is explicitly supported to allow drafting rules, creating templates, and performing maintenance or troubleshooting without deleting the rule.
2. **Action Types**:
   - `banner`: Top or bottom docked horizontal page banners.
   - `page_border`: Viewport perimeter framing.
   - `corner_badge`: Viewport corner badges (pill or ribbon).
   - `tab_title`: Dynamic prefixing, suffixing, or replacement of browser tab titles.
3. **Execution**: Multiple actions run in parallel within an isolated Shadow DOM container.
4. **Variable Interpolation**: Action text and content templates support variable substitution (e.g. `"$CLUSTER"`).
5. **Conditional Actions (Predicates)**: Each action can optionally declare a `predicate` expression using logical operators (`and`, `or`, `xor`, `not`) with parentheses `(...)` for grouping. An action only executes if its predicate evaluates to `true` (unconditional if omitted).

---

## 2. Configuration Schema (JSON)

```json
{
  "actions": [
    {
      "type": "tab_title",
      "mode": "prefix",
      "text": "[PROD] "
    },
    {
      "type": "page_border",
      "width": "4px",
      "color": "#B71C1C"
    },
    {
      "type": "corner_badge",
      "corner": "top-right",
      "text": "PRODUCTION",
      "color": "#B71C1C"
    },
    {
      "type": "banner",
      "position": "top",
      "color": "#B71C1C",
      "content": "PRODUCTION ENVIRONMENT",
      "predicate": "($ROLE == 'admin' and not ($DEBUG == 'true'))"
    }
  ]
}
```

### JSON Compatibility Contract
- `actions` is an array of action objects discriminated by the `type` property.
- `actions` is optional and defaults to `[]`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action
Feature: Action Execution and Lifecycle
  As a user
  I want actions injected into matched pages with support for 0:m multiplicity
  So that I have flexible visual cues and can draft or maintain rules safely

  Scenario: Zero actions permits drafting without error
    Given a matched rule configured with 0 actions
    When the action stage executes
    Then no DOM elements should be injected
    And the browser tab title should remain untouched
    And the execution should complete with status success

  Scenario: Execute multiple actions simultaneously
    Given a matched rule configured with actions:
      | Type        | Config                                      |
      | banner      | position: top, color: #B71C1C, text: "PROD" |
      | page_border | width: 4px, color: #B71C1C                  |
      | tab_title   | prefix: "[PROD] "                           |
    When the action stage executes
    Then an isolated Shadow Root must contain the top banner and page border
    And the browser tab title must begin with "[PROD] "

  Scenario: Teardown on rule deactivation
    Given active actions rendered for rule "Dev Mode"
    When the rule becomes inactive or URL navigates away
    Then all injected action elements must be removed from the DOM
    And the tab title must revert to its original title

  Scenario: Conditional action execution using predicate with boolean logic
    Given variable "$ROLE" equals "admin"
    And variable "$DEBUG" equals "false"
    And a matched rule with an action having predicate "($ROLE == 'admin' and not ($DEBUG == 'true'))"
    When the action stage executes
    Then the action must execute because the predicate evaluates to true
```
