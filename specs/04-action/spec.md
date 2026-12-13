# Specification: 04 - Action Stage

## 1. Functional Requirements
1. **Multiplicity (`0:m`)**: A configuration may define zero or more actions (`actions` array).
   - In production use, an enabled configuration typically defines at least 1 action to produce visual output.
   - Declaring 0 actions is explicitly supported to allow drafting rules, creating templates, and performing maintenance or troubleshooting without deleting the configuration.
2. **Action Types (`kebab-case`, strict discriminated union on `type`)**:
   - `banner`: Top or bottom docked horizontal page banners (`banners/spec.md`).
   - `page-border`: Viewport perimeter framing (`borders/spec.md`).
   - `corner-badge`: Viewport corner pill badges (`corner-badges/spec.md`).
   - `diagonal-banner`: A colored diagonal strip with text across one viewport corner (`diagonal-banner/spec.md`).
   - `browser-tab`: Dynamic prefixing, suffixing, or replacement of browser tab titles, optional tab coloring (favicon & `theme-color`), and optional native tab grouping (`tab-title/spec.md`).
3. **Shadow DOM Isolation Container**:
   - Visual indicators (`banner`, `corner-badge`, `page-border`, `diagonal-banner`) must mount within a singleton container element `#__labeler_indicator_host__` attached to `document.documentElement`.
   - The container must host an open Shadow Root (`mode: "open"`) to guarantee full CSS encapsulation (no style leakage into or from host applications).
   - The host container must occupy the full viewport with `z-index: 2147483647` and `pointer-events: none` by default.
   - Non-interactive indicators (such as `page-border` and `diagonal-banner`) must maintain `pointer-events: none` to guarantee 100% click-through transparency for underlying web applications.
4. **Strict Variable Interpolation (`{{$VAR}}`)**:
   - Action `text` supports variable substitution exclusively with `{{$NAME}}` tokens where `NAME` is a variable declared by an extraction or transformation in the same configuration.
   - Missing (`undefined`) declared variables render as `""` (never `"undefined"` or `"null"`).
   - Implicit template reads (`{{hostname}}`, `{{path}}`, `?env=`, bare query names, `{{cookie.x}}`, `{{localStorage.x}}`) are **not** supported. Every dynamic value must come from a declared extraction or transformation.
   - Layer 2 validation **errors** on any `{{...}}` token in action `text` that is not `{{$NAME}}` referencing a declared variable, and **warns** on any bare `$NAME` outside `{{ }}` that matches a declared variable.
5. **Conditional Actions & Activation (`enabled`, `predicate`)**:
   - Each action has an optional `id` (non-blank string `/\S/`), optional `enabled` boolean (default `true`), and optional `predicate` expression (`predicates/spec.md`).
   - A disabled action (`enabled: false`) is skipped at runtime (`skipped-disabled`).
   - An enabled action executes if its `predicate` is omitted, empty, or evaluates to `true`.
6. **Testability Identifiers**:
   - Host Root: `data-testid="labeler-indicator-root"`
   - Page Border: `data-testid="indicator-border"`
   - Top Banner: `data-testid="indicator-banner-top"`
   - Bottom Banner: `data-testid="indicator-banner-bottom"`
   - Corner Badge: `data-testid="indicator-corner-badge"`
   - Diagonal Banner: `data-testid="indicator-diagonal-banner"`
7. **Already-Open Tabs**:
   - Indicators of the winning configuration must appear in tabs that were already open before the extension was installed, updated, re-enabled, or granted host access, without requiring a page reload, regardless of action type (`banner`, `page-border`, `corner-badge`, `diagonal-banner`, or `browser-tab`).
   - Non-matching tabs and discarded tabs must not receive background script injection.
   - Re-injecting after an extension update or reload must tear down any orphaned indicator state first so tab title prefixes do not stack and top-banner page shifts do not double.

---

## 2. Configuration Schema (JSON)

```json
{
  "actions": [
    {
      "id": "act-tab",
      "type": "browser-tab",
      "mode": "prefix",
      "text": "[PROD] "
    },
    {
      "id": "act-border",
      "type": "page-border",
      "width": 4,
      "style": "solid",
      "color": "#B71C1C"
    },
    {
      "id": "act-badge",
      "type": "corner-badge",
      "corner": "top-right",
      "text": "PRODUCTION",
      "color": "#B71C1C"
    },
    {
      "id": "act-diag",
      "type": "diagonal-banner",
      "corner": "top-left",
      "text": "PROD",
      "color": "#B71C1C",
      "angle": 45,
      "height": 32,
      "distanceFromCorner": 48
    },
    {
      "id": "act-banner",
      "type": "banner",
      "position": "top",
      "color": "#B71C1C",
      "text": "PRODUCTION · {{$CLUSTER}}",
      "predicate": "($ROLE == 'admin' and not ($DEBUG == 'true'))"
    }
  ]
}
```

### JSON Compatibility Contract
- `actions` is an optional array of strict action objects discriminated by `type` (`"banner"`, `"diagonal-banner"`, `"corner-badge"`, `"page-border"`, `"browser-tab"`), defaulting to `[]`. Unknown properties are rejected.
- All pixel lengths (`height`, `width`, `textSize`, `distanceFromCorner`) are plain JSON numbers.
- All text-bearing actions use `text` (non-blank string `/\S/`) and `textFont`.
- Shared optional fields on every action: `id` (`/\S/`), `enabled` (boolean, default `true`), `predicate` (string).
- Legacy action types (`page_border`, `corner_badge`, `diagonal_banner`, `tab_title`, `border`, `badge`, `tab`, `ribbon`, `top_banner`, `bottom_banner`, `cornerBadge`, `tabTitle`) and legacy fields (`content`, `font`, `isActive`, `pushContent`, `bannerSize`) are not accepted in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action
Feature: Action Execution and Lifecycle
  As a user
  I want actions injected into matched pages with support for 0:m multiplicity and isolated Shadow DOM
  So that I have flexible visual cues and can draft or maintain rules safely without style conflicts

  Scenario: Zero actions permits drafting without error
    Given a matched configuration configured with 0 actions
    When the action stage executes
    Then no DOM elements should be injected
    And the browser tab title should remain untouched
    And the execution should complete with status success

  Scenario: Execute multiple actions simultaneously in isolated Shadow DOM
    Given a matched configuration configured with actions:
      | Type        | Config                                      |
      | banner      | position: top, color: #B71C1C, text: "PROD" |
      | page-border | width: 4, color: #B71C1C                    |
      | browser-tab | mode: prefix, text: "[PROD] "               |
    When the action stage executes
    Then an isolated Shadow Root with testid "labeler-indicator-root" must contain the top banner and page border
    And the page border must have data-testid "indicator-border"
    And the top banner must have data-testid "indicator-banner-top"
    And the browser tab title must begin with "[PROD] "

  Scenario: Teardown on configuration deactivation
    Given active actions rendered for configuration "Dev Mode"
    When the configuration is disabled or URL navigates away
    Then all injected action elements must be removed from the DOM
    And the tab title must revert to its original title

  Scenario: Conditional action execution using predicate with boolean logic
    Given variable "$ROLE" equals "admin"
    And variable "$DEBUG" equals "false"
    And a matched configuration with an action having predicate "($ROLE == 'admin' and not ($DEBUG == 'true'))"
    When the action stage executes
    Then the action must execute because the predicate evaluates to true

  Scenario: Undeclared template token fails Layer 2 validation
    Given a configuration declaring only variable "ENV"
    And a banner action with text "ENV: {{$MISSING}}"
    When Layer 2 semantic validation runs
    Then validation must fail with an error for undeclared template variable "MISSING"

  Scenario: Bare variable reference in action text produces a Layer 2 warning
    Given a configuration declaring variable "ENV"
    And a banner action with text "ENV: $ENV"
    When Layer 2 semantic validation runs
    Then validation should succeed with a warning advising "{{$ENV}}" syntax

  Scenario: Already-open tab receives indicators without a page reload
    Given a web page was already open before the extension was installed, updated, or granted host access
    And a matching enabled configuration has only a top banner action (no browser-tab action)
    When the extension initializes or configurations are updated
    Then the content script is injected into the matching open tab
    And the top banner renders without reloading the page
    And any orphaned indicators from a prior extension instance are cleanly replaced without duplicating title prefixes or page shifts
```
