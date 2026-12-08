# Specification: 06.3 - Configuration Management View

The **Management View** is the workspace for maintaining configurations: list, add, edit, delete, enable/disable and reorder. It is no longer the primary page; the side panel opens on the Current Tab View (`specs/06-user-interface/current-tab-view/spec.md`). Reordering is specified in `reordering/spec.md`.

## 1. Functional Requirements

1. **Entry points**:
   - The header `⚙ Manage` button (`btn-header-manage`).
   - The `"Manage order"` button on a shadowed item in the Current Tab View. This entry scrolls to that configuration's card and highlights it (`is-highlighted`) for a short time.

2. **List display**:
   - Displays all stored configurations in evaluation order, including disabled ones.
   - Has an `"+ Add"` control that opens the Add Configuration View.

3. **Configuration card** (`config-card-${id}`):
   - The grip (Reorderable List, see `reordering/spec.md`).
   - The evaluation position (`#N`).
   - The name (`config-name-${id}`).
   - The first trigger pattern (`config-pattern-${id}`).
   - The action summary (`config-actions-${id}`).
   - The enable toggle (`toggle-active-${id}`). Changing it saves at once.
   - A status pill (`config-status-${id}`) for the current page, with the same values and rules as the Current Tab View: `Applied`, `⚠ Shadowed`, `No match`, `Disabled`. For a shadowed card, `"Hidden by #N <applied name>"` appears on the pattern line and in the pill tooltip.
   - A row menu (`menu-wrapper-${id}`) with Edit, Clone, Disable/Enable, Share… (`menu-item-share-${id}`, `specs/05-configuration/share-configuration/spec.md`) and Delete. Its trigger (`menu-trigger-${id}`, accessible name `Configuration <name> menu`) shows the Edit icon (a pen over an open square). It opens on hover and on click, with the same hover, click and keyboard rules as the action card menu (`multiple-actions/spec.md` §3, Action Menu).
   - Clicking the card body opens the Edit Configuration View.
   - Status pills update at once after every enable toggle, delete, reorder step and drop, and when the current page changes.

4. **Delete**:
   - Delete (`btn-delete-${id}`) removes the configuration from storage at once and updates the list. No confirmation dialog (unchanged behavior).

5. **Search**:
   - A search input (`search-input`) filters cards in real time by name or trigger pattern.
   - While the search text is not empty, reordering is disabled and the hint `"Clear search to reorder"` (`hint-reorder-disabled`) is shown.
   - When configurations are stored but none matches the search text, shows `"No configurations match your search."` (`search-no-results`), not `empty-state`.

6. **Empty state**:
   - When no configurations are stored, shows `empty-state` with an `"+ Add Configuration"` button (`btn-empty-add`).

7. **Navigation return**:
   - When the Add or Edit Configuration View is opened from this view, `Save Configuration` and `Cancel` return to this view.

8. **UI Testability Identifiers (Stable Contract)**:
   - View: `view-manage`, `config-list`, `search-input`, `hint-reorder-disabled`, `empty-state`, `btn-empty-add`, `search-no-results`
   - Card: `config-card-${id}`, `config-name-${id}`, `config-pattern-${id}`, `config-actions-${id}`, `config-status-${id}`, `toggle-active-${id}`, `menu-wrapper-${id}`, `menu-trigger-${id}`, `btn-delete-${id}`
   - Reorder: see `reordering/spec.md`.

---

## 2. Configuration Schema (JSON)

The view edits existing fields only: array order, `isActive`, and deletion of whole configurations.

```json
{
  "id": "config-prod-console",
  "name": "Prod Console Guard",
  "isActive": true,
  "triggers": [{ "type": "domain", "pattern": "app.prod.example.com", "matchType": "exact" }],
  "extractions": [],
  "transformations": [],
  "actions": [{ "type": "page_border", "color": "red", "width": "4px" }]
}
```

### JSON Compatibility Contract
- Every write updates both storage keys (`configurations` and `labeler_rules`).
- The enable toggle writes only `isActive`. Other fields are unchanged.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @management
Feature: Configuration Management View
  As an extension user
  I want one place to maintain all configurations
  So that I can add, edit, enable, delete and order them

  Background:
    Given these configurations in evaluation order:
      | Position | Id                  | Name               | Enabled | Trigger              |
      | 1        | config-prod-console | Prod Console Guard | true    | app.prod.example.com |
      | 2        | config-all-prod     | All Prod           | true    | *.prod.example.com   |
    And the active tab is "https://app.prod.example.com/"

  Scenario: Cards show status for the current page
    When the user clicks "btn-header-manage"
    Then "view-manage" must be displayed
    And "config-status-config-prod-console" must show "Applied"
    And "config-status-config-all-prod" must show "⚠ Shadowed"
    And "config-card-config-all-prod" must show "Hidden by #1 Prod Console Guard"

  Scenario: Enable toggle updates status at once
    Given the user is on "view-manage"
    When the user switches "toggle-active-config-prod-console" off
    Then the configuration must be saved with "isActive" false
    And "config-status-config-prod-console" must show "Disabled"
    And "config-status-config-all-prod" must show "Applied"

  Scenario: Delete a configuration
    Given the user is on "view-manage"
    When the user clicks "btn-delete-config-prod-console"
    Then the configuration must be removed from storage
    And "config-card-config-prod-console" must disappear
    And "config-status-config-all-prod" must show "Applied"

  Scenario: Search disables reordering
    Given the user is on "view-manage"
    When the user types "All" in "search-input"
    Then only "config-card-config-all-prod" must be listed
    And "config-drag-handle-config-all-prod" must be disabled
    And "hint-reorder-disabled" must show "Clear search to reorder"
    When the user clears "search-input"
    Then "config-drag-handle-config-all-prod" must be enabled

  Scenario: Edit from the Management View returns to it
    Given the user is on "view-manage"
    When the user clicks "config-card-config-all-prod"
    And clicks "btn-cancel"
    Then "view-manage" must be displayed

  Scenario: Empty state
    Given no configurations are stored
    When the user opens "view-manage"
    Then "empty-state" must be displayed
    And "btn-empty-add" must be available
```
