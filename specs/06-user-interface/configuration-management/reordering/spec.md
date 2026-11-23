# Specification: 06.3.1 - Configuration Reordering (Evaluation Order)

The configuration list in the Management View is a **Reorderable List** (`specs/06-user-interface/design-system/reorderable-list/spec.md`). This spec adds only the configuration-specific rules. Evaluation order decides which matching configuration is applied (`specs/spec.md`, First-Match-Wins).

## 1. Functional Requirements

1. **Pattern binding**:
   - Entity: `config`. Key: configuration `id`.
   - Row label for announcements: the configuration name.
   - All interaction, visual states, keyboard support and boundaries follow the Reorderable List spec.

2. **Preview while lifted**:
   - While a card is lifted, each step updates the positions (`#N`) and every status pill (`config-status-${id}`) at once, as if the order were saved. This shows the effect of the move before the drop.
   - Storage is not written while a card is lifted.

3. **Commit on drop**:
   - A drop saves the new array order to storage at once, in one write that updates both storage keys (`configurations` and `labeler_rules`).
   - The write triggers `chrome.storage.onChanged`, so open tabs re-evaluate and the Current Tab View updates.
   - A cancel (Escape), or a drop at the original position, writes nothing.
   - A drag-and-drop drop also saves at once, in one write.

4. **Stored order changes while a card is lifted**:
   - When stored configurations change from another source (another window, import or sync) while a card is lifted, the lift is cancelled without a write.
   - The list then shows the new stored order, and `config-reorder-status` announces `"Order changed elsewhere. Lift cancelled."`.

5. **Disabled while filtered**:
   - While the search text is not empty, reordering is disabled (see `../spec.md`).

6. **UI Testability Identifiers (Stable Contract)**:
   - Grip: `config-drag-handle-${id}`
   - Up chevron (while lifted): `btn-move-up-config-${id}`
   - Down chevron (while lifted): `btn-move-down-config-${id}`
   - Live region: `config-reorder-status`

---

## 2. Configuration Schema (JSON)

Reordering changes only the position of items in the `configurations` array.

Before:

```json
{
  "configurations": [
    { "id": "config-prod-console", "name": "Prod Console Guard", "isActive": true, "triggers": [{ "type": "domain", "pattern": "app.prod.example.com", "matchType": "exact" }], "extractions": [], "transformations": [], "actions": [] },
    { "id": "config-all-prod", "name": "All Prod", "isActive": true, "triggers": [{ "type": "domain", "pattern": "*.prod.example.com", "matchType": "subdomain" }], "extractions": [], "transformations": [], "actions": [] }
  ]
}
```

After moving `config-all-prod` to position 1:

```json
{
  "configurations": [
    { "id": "config-all-prod", "name": "All Prod", "isActive": true, "triggers": [{ "type": "domain", "pattern": "*.prod.example.com", "matchType": "subdomain" }], "extractions": [], "transformations": [], "actions": [] },
    { "id": "config-prod-console", "name": "Prod Console Guard", "isActive": true, "triggers": [{ "type": "domain", "pattern": "app.prod.example.com", "matchType": "exact" }], "extractions": [], "transformations": [], "actions": [] }
  ]
}
```

### JSON Compatibility Contract
- No `order` or `priority` field is added. Every configuration keeps all its properties.
- Both storage keys hold the same order after a drop.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @management @reorder
Feature: Reorder configurations to change evaluation order
  As an extension user
  I want to change the order of configurations
  So that I control which matching configuration is applied

  Background:
    Given these configurations in evaluation order:
      | Position | Id                  | Name               | Trigger              |
      | 1        | config-prod-console | Prod Console Guard | app.prod.example.com |
      | 2        | config-all-prod     | All Prod           | *.prod.example.com   |
      | 3        | config-staging      | Staging            | app.staging.example.com |
    And the active tab is "https://app.prod.example.com/"
    And the user is on "view-manage"

  Scenario: Lift, preview and drop a configuration with the keyboard
    When the user focuses "config-drag-handle-config-all-prod" and presses Space
    Then "btn-move-up-config-config-all-prod" must be visible
    When the user presses ArrowUp
    Then "config-status-config-all-prod" must show "Applied"
    And "config-status-config-prod-console" must show "⚠ Shadowed"
    And storage must still hold the original order
    When the user presses Enter
    Then storage key "configurations" must hold the order "config-all-prod", "config-prod-console", "config-staging"
    And storage key "labeler_rules" must hold the same order
    And "config-reorder-status" must announce "Dropped All Prod at position 1 of 3"

  Scenario: Reorder changes the page indicators
    When the user lifts "config-all-prod", moves it up and drops it
    Then the page "https://app.prod.example.com/" must show the indicators of "All Prod"
    And the Current Tab View must show "All Prod" as applied

  Scenario: Cancel restores order and writes nothing
    When the user lifts "config-prod-console" and presses ArrowDown
    And presses Escape
    Then "config-status-config-prod-console" must show "Applied"
    And storage must not be written

  Scenario: Drag and drop saves in one write
    When the user drags "config-drag-handle-config-staging" above "config-card-config-prod-console"
    And releases the pointer
    Then storage must be written exactly once
    And the order must be "config-staging", "config-prod-console", "config-all-prod"

  Scenario: Highlighted card from the Current Tab View can be moved at once
    Given the user opened "view-manage" from "btn-shadowed-manage-config-all-prod"
    Then "config-card-config-all-prod" must show "is-highlighted"
    When the user clicks "config-drag-handle-config-all-prod" and clicks "btn-move-up-config-config-all-prod"
    And clicks outside the list
    Then "config-status-config-all-prod" must show "Applied"

  Scenario: Stored order changes while a card is lifted
    Given the user lifted "config-all-prod" and pressed ArrowUp
    When another window saves the order "config-staging", "config-prod-console", "config-all-prod"
    Then no card must be lifted
    And the list must show the order "config-staging", "config-prod-console", "config-all-prod"
    And "config-reorder-status" must announce "Order changed elsewhere. Lift cancelled."
    And this side panel must not write to storage
```
