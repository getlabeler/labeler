# Specification: 06.2 - Current Tab View (Primary Page)

The **Current Tab View** is the view the side panel opens on. It shows how the stored configurations relate to the page in the active tab: which configuration is **applied**, which are **shadowed**, and the status of every configuration. Terms follow `glossary.md` §1 (Match, Applied Configuration, Shadowed Configuration, Enabled/Disabled, Evaluation Order).

## 1. Functional Requirements

1. **Default view**:
   - Every time the side panel opens, it shows the Current Tab View. The side panel does not remember the last view.
   - The header brand title `🏷️ Labeler` is a button (`btn-header-home`) that opens this view from any other view.

2. **Current page**:
   - The current page is the active tab in the window that hosts the side panel.
   - The view evaluates the current page URL (`href`, hostname, port, pathname, search).
   - Pages without an evaluable web URL (for example `chrome://` pages, the new tab page, or a tab with no URL) have no match. The view shows the empty applied state for them.

3. **Matching and status**:
   - A configuration **matches** when it is enabled (`isActive` is not `false`) and at least one of its triggers matches the current page URL.
   - Matching uses the same trigger evaluation contract as the content script (`specs/01-trigger/`). The side panel and the page must never disagree about which configuration is applied.
   - Predicates and actions have no effect on matching. A matching configuration with zero actions, or with every action gated off by its predicate, is still applied or shadowed.
   - Every configuration has exactly one status for the current page:
     - `Applied`: the first matching configuration in evaluation order.
     - `Shadowed`: matches, but comes after the applied configuration.
     - `No match`: enabled, but no trigger matches.
     - `Disabled`: `isActive` is `false`. A disabled configuration is never applied or shadowed, even when its triggers match the URL.
   - A page has zero or one applied configuration.

4. **Live updates**:
   - The view recalculates all statuses, without user action, when:
     - The active tab changes.
     - The active tab URL changes, including client-side (SPA) navigation that changes the URL.
     - Stored configurations change (from this side panel, another window, import, or sync).

5. **Section order**:
   - The view has three sections in this order:
     1. Applied Configuration.
     2. Shadowed Configurations warning (only when it has items).
     3. All Configurations.

6. **Applied Configuration section** (`section-applied`):
   - When a configuration is applied, the section shows one card (`applied-config-card`) with:
     - The evaluation position (`#N`).
     - The configuration name.
     - The first trigger pattern, and `+N more` when it has more triggers.
     - The action summary (count and type badges).
   - Clicking the card opens the Edit Configuration View for that configuration.
   - When no configuration is applied, the section shows the empty state `applied-empty` with the text `"No configuration applies to this page"`.

7. **Shadowed Configurations warning** (`section-shadowed`):
   - The section is in the DOM only when at least one configuration is shadowed.
   - It has a warning heading with the count, for example `"⚠ 2 configurations match this page but are hidden"`.
   - Each shadowed configuration is one item (`shadowed-item-${id}`) in evaluation order, with:
     - The evaluation position and the name.
     - The text `"Hidden by #N <applied name>"`.
     - A `"Manage order"` button (`btn-shadowed-manage-${id}`).
   - `"Manage order"` opens the Management View, scrolls to that configuration's card and highlights it (`is-highlighted`) for a short time.
   - The warning offers no inline reorder.

8. **All Configurations section** (`section-all-configurations`):
   - Shows every stored configuration in evaluation order, including disabled ones.
   - Each row (`all-config-row-${id}`) shows the position (`#N`), the name, the first trigger pattern, and a status pill (`config-status-${id}`) with `Applied`, `Shadowed`, `No match` or `Disabled`.
   - The `Shadowed` pill shows only `"⚠ Shadowed"`. The text `"Hidden by #N <applied name>"` appears on the pattern line and in the pill tooltip.
   - The list is read-only: no delete, no reorder, no enable toggle. These stay in the Management View.
   - Clicking a row opens the Edit Configuration View for that configuration.
   - When no configurations are stored, the section shows `empty-state` with an `"+ Add Configuration"` button (`btn-empty-add`).

9. **Navigation return**:
   - When the Add or Edit Configuration View is opened from this view, `Save Configuration` and `Cancel` return to this view.

10. **UI Testability Identifiers (Stable Contract)**:
    - View: `view-current-tab`
    - Header home: `btn-header-home`
    - Applied: `section-applied`, `applied-config-card`, `applied-empty`
    - Shadowed: `section-shadowed`, `shadowed-item-${id}`, `btn-shadowed-manage-${id}`
    - All: `section-all-configurations`, `all-config-row-${id}`, `config-status-${id}`, `empty-state`, `btn-empty-add`

### Known follow-up (out of scope)
- The background service worker has its own hostname-only first-match loop (`src/background/index.ts`). It ignores regex, wildcard and port semantics. It must be aligned with `specs/01-trigger/` in a separate change. This spec does not change background behavior.

---

## 2. Configuration Schema (JSON)

The view adds no fields. It reads `isActive`, `triggers` and array order.

```json
{
  "configurations": [
    {
      "id": "config-prod-console",
      "name": "Prod Console Guard",
      "isActive": true,
      "triggers": [{ "type": "domain", "pattern": "app.prod.example.com", "matchType": "exact" }],
      "extractions": [],
      "transformations": [],
      "actions": [{ "type": "page_border", "color": "red", "width": "4px" }]
    },
    {
      "id": "config-all-prod",
      "name": "All Prod",
      "isActive": true,
      "triggers": [{ "type": "domain", "pattern": "*.prod.example.com", "matchType": "subdomain" }],
      "extractions": [],
      "transformations": [],
      "actions": [{ "type": "banner", "position": "top", "content": "PROD" }]
    },
    {
      "id": "config-old-prod",
      "name": "Old prod rule",
      "isActive": false,
      "triggers": [{ "type": "domain", "pattern": "app.prod.example.com", "matchType": "exact" }],
      "extractions": [],
      "transformations": [],
      "actions": []
    }
  ]
}
```

On `https://app.prod.example.com/` this gives: `config-prod-console` is Applied, `config-all-prod` is Shadowed, `config-old-prod` is Disabled.

### JSON Compatibility Contract
- `isActive` absent is treated as enabled (`true`), as in the pipeline.
- Status is derived at runtime and is never written to storage.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @current-tab
Feature: Current Tab View
  As an extension user
  I want the side panel to open on what applies to the current page
  So that I can see which configuration runs here and which ones are hidden

  Background:
    Given these configurations in evaluation order:
      | Position | Id                  | Name               | Enabled | Trigger                    |
      | 1        | config-prod-console | Prod Console Guard | true    | app.prod.example.com       |
      | 2        | config-all-prod     | All Prod           | true    | *.prod.example.com         |
      | 3        | config-staging      | Staging            | true    | app.staging.example.com    |
      | 4        | config-old-prod     | Old prod rule      | false   | app.prod.example.com       |

  Scenario: Side panel opens on the Current Tab View
    When the user opens the side panel
    Then "view-current-tab" must be displayed
    And the sections must be in the order "section-applied", "section-shadowed", "section-all-configurations"

  Scenario: Applied and shadowed configurations on a matching page
    Given the active tab is "https://app.prod.example.com/dashboard"
    When the user opens the side panel
    Then "applied-config-card" must show "Prod Console Guard"
    And "section-shadowed" must be displayed
    And "shadowed-item-config-all-prod" must show "Hidden by #1 Prod Console Guard"
    And "config-status-config-prod-console" must show "Applied"
    And "config-status-config-all-prod" must show "⚠ Shadowed"
    And "config-status-config-staging" must show "No match"
    And "config-status-config-old-prod" must show "Disabled"

  Scenario: Disabled configuration is never applied or shadowed
    Given the active tab is "https://app.prod.example.com/"
    Then "shadowed-item-config-old-prod" must not exist

  Scenario: Shadowed warning is absent when nothing is shadowed
    Given the active tab is "https://app.staging.example.com/"
    When the user opens the side panel
    Then "applied-config-card" must show "Staging"
    And "section-shadowed" must not exist

  Scenario: No configuration applies
    Given the active tab is "https://unrelated.example.org/"
    When the user opens the side panel
    Then "applied-empty" must show "No configuration applies to this page"
    And "section-shadowed" must not exist
    And "section-all-configurations" must list 4 rows

  Scenario: Non-web page has no match
    Given the active tab is "chrome://extensions"
    When the user opens the side panel
    Then "applied-empty" must be displayed

  Scenario: Configuration with zero actions is still applied
    Given configuration "config-prod-console" has 0 actions
    And the active tab is "https://app.prod.example.com/"
    Then "applied-config-card" must show "Prod Console Guard"
    And "shadowed-item-config-all-prod" must be displayed

  Scenario: View follows tab switches and navigation
    Given the side panel is open on "https://app.prod.example.com/"
    When the user switches to a tab on "https://app.staging.example.com/"
    Then "applied-config-card" must show "Staging"
    When the page navigates client-side to "https://app.prod.example.com/home"
    Then "applied-config-card" must show "Prod Console Guard"

  Scenario: View follows storage changes
    Given the side panel is open on "https://app.prod.example.com/"
    When configuration "config-prod-console" is disabled in storage
    Then "applied-config-card" must show "All Prod"
    And "section-shadowed" must not exist

  Scenario: Manage order opens the Management View on the shadowed card
    Given the active tab is "https://app.prod.example.com/"
    When the user clicks "btn-shadowed-manage-config-all-prod"
    Then "view-manage" must be displayed
    And "config-card-config-all-prod" must be scrolled into view and show "is-highlighted"

  Scenario: Rows open the Edit view and return here
    Given the active tab is "https://app.prod.example.com/"
    When the user clicks "all-config-row-config-staging"
    Then the Edit Configuration View must show "Staging"
    When the user clicks "btn-cancel"
    Then "view-current-tab" must be displayed

  Scenario: Empty state when no configurations exist
    Given no configurations are stored
    When the user opens the side panel
    Then "applied-empty" must be displayed
    And "empty-state" must be displayed in "section-all-configurations"
    And "btn-empty-add" must be available

  Scenario: Header home returns to the Current Tab View
    Given the user is on "view-manage"
    When the user clicks "btn-header-home"
    Then "view-current-tab" must be displayed
```
