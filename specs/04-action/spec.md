# Specification: 04 - Action Stage

## 1. Functional Requirements
1. **Multiplicity (`0:m`)**: A rule may define zero or more actions (`actions` array).
   - In production use, an active rule typically defines at least 1 action to produce visual output.
   - Declaring 0 actions is explicitly supported to allow drafting rules, creating templates, and performing maintenance or troubleshooting without deleting the rule.
2. **Action Types**:
   - `banner`: Top or bottom docked horizontal page banners.
   - `page_border`: Viewport perimeter framing.
   - `corner_badge`: Viewport corner badges (pill).
   - `diagonal_banner`: A colored diagonal strip with text across one viewport corner (corner ribbon, corner triangle, or a horizontal or vertical strip at 0° or 90°). See `diagonal-banner/spec.md`.
   - `tab_title`: Dynamic prefixing, suffixing, or replacement of browser tab titles.
3. **Shadow DOM Isolation Container**:
   - Visual indicators (banners, badges, borders, diagonal banners) must mount within a singleton container element `#__labeler_indicator_host__` attached to `document.documentElement`.
   - The container must host an open Shadow Root (`mode: "open"`) to guarantee full CSS encapsulation (no style leakage into or from host applications).
   - The host container must occupy the full viewport with `z-index: 2147483647` and `pointer-events: none` by default.
   - Non-interactive indicators (such as `page_border` and `diagonal_banner`) must maintain `pointer-events: none` to guarantee 100% click-through transparency for underlying web applications.
4. **Variable Interpolation**: Action text and content templates support variable substitution (e.g. `"$CLUSTER"`).
5. **Conditional Actions (Predicates)**: Each action can optionally declare a `predicate` expression using logical operators (`and`, `or`, `xor`, `not`) with parentheses `(...)` for grouping. An action only executes if its predicate evaluates to `true` (unconditional if omitted).
6. **Testability Identifiers**:
   - Host Root: `data-testid="labeler-indicator-root"`
   - Page Border: `data-testid="indicator-border"`
   - Top Banner: `data-testid="indicator-banner-top"`
   - Bottom Banner: `data-testid="indicator-banner-bottom"`
   - Corner Badge: `data-testid="indicator-corner-badge"`
   - Diagonal Banner: `data-testid="indicator-diagonal-banner"`
7. **Already-Open Tabs**:
   - Indicators of the winning configuration must appear in tabs that were already open before the extension was installed, updated, re-enabled, or granted host access, without requiring a page reload, regardless of action type (banner, border, corner badge, diagonal banner, or tab title).
   - Non-matching tabs and discarded tabs must not receive background script injection.
   - Re-injecting after an extension update or reload must tear down any orphaned indicator state first so tab title prefixes do not stack and top-banner page shifts do not double.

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
      "type": "diagonal_banner",
      "corner": "top-left",
      "content": "PROD",
      "color": "#B71C1C",
      "angle": 45,
      "height": "32px",
      "distanceFromCorner": "48px"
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
- `actions` is an array of action objects discriminated by the `type` property (`"page_border"`, `"banner"`, `"corner_badge"`, `"diagonal_banner"`, `"tab_title"`).
- `actions` is optional and defaults to `[]`.
- Legacy keys (`"border"`, `"banners"`, `"cornerBadge"`, `"tabTitle"`) are normalized to canonical action objects.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action
Feature: Action Execution and Lifecycle
  As a user
  I want actions injected into matched pages with support for 0:m multiplicity and isolated Shadow DOM
  So that I have flexible visual cues and can draft or maintain rules safely without style conflicts

  Scenario: Zero actions permits drafting without error
    Given a matched rule configured with 0 actions
    When the action stage executes
    Then no DOM elements should be injected
    And the browser tab title should remain untouched
    And the execution should complete with status success

  Scenario: Execute multiple actions simultaneously in isolated Shadow DOM
    Given a matched rule configured with actions:
      | Type        | Config                                      |
      | banner      | position: top, color: #B71C1C, text: "PROD" |
      | page_border | width: 4px, color: #B71C1C                  |
      | tab_title   | prefix: "[PROD] "                           |
    When the action stage executes
    Then an isolated Shadow Root with testid "labeler-indicator-root" must contain the top banner and page border
    And the page border must have data-testid "indicator-border"
    And the top banner must have data-testid "indicator-banner-top"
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

  Scenario: Already-open tab receives indicators without a page reload
    Given a web page was already open before the extension was installed, updated, or granted host access
    And a matching active configuration has only a top banner action (no tab_title action)
    When the extension initializes or configurations are updated
    Then the content script is injected into the matching open tab
    And the top banner renders without reloading the page
    And any orphaned indicators from a prior extension instance are cleanly replaced without duplicating title prefixes or page shifts
```
