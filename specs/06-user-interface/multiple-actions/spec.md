# Specification: 06.1 - Multiple Actions Configuration & Ordering

## 1. Functional Requirements

1. **Multi-Action Configuration Support (`0:m`)**:
   - When creating a new configuration or editing an existing configuration in the side panel UI, users are not restricted to a single action. Each configuration supports zero, one, or multiple actions (`actions: Action[]`).
   - Every active configuration that matches an evaluated webpage executes all of its configured actions concurrently.
   - Configurations with 0 actions are explicitly permitted to support drafting, templating, and troubleshooting without visual output.

2. **Sequential Application Order in JSON**:
   - Actions must be executed and applied strictly in the sequential order in which they are configured in the JSON `actions` array (`actions[0]`, `actions[1]`, ..., `actions[n-1]`).
   - **DOM Indicator Rendering & Stacking**:
     - Visual DOM elements (banners, page borders, corner badges, diagonal banners) mount inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) in configured array order.
     - Later actions in the array stack or render after earlier actions in DOM tree sequence, ensuring predictable visual precedence and styling layering.
   - **Tab Title Mutations**:
     - When multiple `tab_title` actions are present, they are applied sequentially to the document title in their configured array order (e.g. Action 1 adds a prefix `"[PROD] "`, Action 2 appends a suffix `" - US-EAST"`).

3. **Action Management UI Workflows**:
   - **Action List Presentation**:
     - The configuration form (both Add and Edit views) displays an ordered list of all currently configured actions for that configuration.
     - Each item in the action list is an action card. It displays:
       - A preview thumbnail (`action-thumbnail-${index}`): a small drawing of a page that shows the indicator in the action's color. A page border is drawn around the page, a banner at the top or bottom, a tab title in a tab bar, a corner badge in its chosen corner, and a diagonal banner as a diagonal strip across its chosen corner. The thumbnail is decorative (`aria-hidden`), because the text next to it names the type.
       - The action type label (e.g. `Page Border`, `Top Banner`, `Bottom Banner`, `Tab Title`, `Corner Badge`, `Diagonal Banner`), followed by the action's color as text (e.g. `#dc2626`).
       - A concise summary of parameters (e.g. `"4px solid, pulse: 3s"`, `"Top banner: 'PROD - SENSITIVE'"`, `"Prefix: '[PROD] '"`, `"Diagonal banner (top-right, 45°): 'PROD'"`). The summary wraps to at most 2 lines and is never cut to a few characters. The full summary is in its tooltip.
       - For a conditional action, a condition line (`action-conditional-${index}`): an `Only when` tag followed by the condition.
         - When the Condition Workbench can show the predicate as rows (`specs/06-user-interface/condition-workbench/spec.md` rule 5), the condition is a plain-language sentence made from the rows, for example `ENV is one of "prod", "staging" and ROLE is not "admin"`. Variable names show in a monospace font, values in quotes. An `xor` join reads `…, or …, but not both`.
         - Otherwise the condition is the full predicate in a monospace font with ligatures off.
         - The condition line wraps to at most 3 lines and is never cut to a few characters. The full predicate is in its tooltip.
       - A status tag at the right of line 1, before the menu trigger (`action-status-${index}`, with `data-state`). It uses the action outcome of `specs/04-action/predicates/spec.md` rule 9, computed in the side panel with the Tab Context values (`specs/06-user-interface/tab-context/spec.md`) and the form's unsaved actions:
         - `Shows here` (`data-state="shows"`): outcome `shown`.
         - `Hidden here` (`data-state="hidden"`): outcome `skipped-condition`. The tooltip holds the deciding clause, for example `False: $DEBUG ($DEBUG is missing)`.
         - `Never shows` (`data-state="invalid"`, danger style): outcome `skipped-invalid`.
         - No status tag when the action is disabled (the `Disabled` tag shows instead), or when the Tab Context is not `ready`.
       - For an action with an invalid predicate (syntax error, undeclared variable or not a string), a danger border and an error line (`action-condition-error-${index}`) with the problem and its fix, for example `$REGOIN is not declared. Add an extraction for it, or edit the condition.`. The card shows this without the editor open, for example after an import.
       - For a disabled action (`isActive: false`), a dashed card border, dimmed content and a `Disabled` tag (`action-disabled-${index}`).
       - One control at the right of line 1: the action menu trigger (`btn-action-menu-${index}`, accessible name `Action <n> menu`). The trigger shows the Edit icon (a pen over an open square, Feather `edit`). The card has no other top-level buttons: there is no top-level trash can.
   - **Action Menu**:
     - The menu opens when the pointer rests on the trigger, and when the user clicks the trigger (or presses Enter/Space on it).
     - A menu opened by hover closes when the pointer leaves the trigger and the menu for more than 200 ms. A click on the trigger keeps it open until the user picks an item, presses Escape or clicks outside the menu.
     - The menu items, in order: `Edit` (with the Edit icon, `btn-edit-action-${index}`), `Clone` (`btn-clone-action-${index}`), `Disable` or `Enable` (`btn-toggle-action-${index}`), `Delete` (with the trash-can icon, danger style, `btn-delete-action-${index}`).
     - Picking an item closes the menu.
     - Keyboard: Enter or Space on the trigger opens the menu and moves focus to the first item. ArrowDown/ArrowUp move between items (with wrap-around), Home/End go to the first/last item. Escape closes the menu and returns focus to the trigger. Tab out of the menu closes it.
     - Only one menu is open at a time. Opening a menu closes any other open menu.
     - The card does not show an index number. The execution order is the list order, and the grip's accessible name gives the position (`"Reorder Action #N <type>…"`).
   - **Adding New Actions**:
     - The UI provides an explicit icon-only add button (`+`, accessible name `Add action`, `btn-add-action`).
     - Clicking the add button presents an action type selector (`select-action-type`) allowing the user to select from available types (`page_border`, `banner`, `tab_title`, `corner_badge`, `diagonal_banner`).
     - Upon selection, the corresponding parameter configuration controls are presented (color picker, size/thickness, text template, position, opacity, animation options).
     - Confirming adds the new action to the end of the configuration's `actions` array.
     - Users can configure multiple actions of different types, or multiple actions of the same type (e.g. both a top banner and a bottom banner).
   - **Editing Existing Actions**:
     - The `Edit` item of each action card's menu (`btn-edit-action-${index}`) is the edit control.
     - Triggering edit opens or expands inline editing controls for that specific action.
     - Modifying parameters immediately updates the visual preview and form state.
     - Changes are committed to the configuration form upon saving the edit.
   - **Saving with the Action Editor Open**:
     - `Save Configuration` with the action editor open includes the action in the editor: it replaces the edited action, or a new action goes at the end.
     - If the action in the editor is not valid (for example, an empty banner text or tab text), `Save Configuration` writes nothing to storage, no matter how many other actions the configuration has. The form stays open. The editor shows the field error, and `error-config-general` reads `Fix the open action before you save: <error>`.
     - Save never drops the edit in the open editor without a message.
   - **Reordering Actions**:
     - The actions list is a **Reorderable List** (`specs/06-user-interface/design-system/reorderable-list/spec.md`). Entity: `action`. Key: array index. Row label: `"Action #N <type badge>"`.
     - All interaction (grip drag, lift to move with ↑/↓, Home/End, drop, cancel), boundaries and announcements follow that spec. A row at rest shows only the grip; the up/down chevrons exist only while the row is lifted.
     - A drop moves the action to its new position in the form's `actions` array and re-indexes the list. It does not write to storage; the order is saved with `Save Configuration`.
     - Reordering immediately updates the form's JSON order, which controls runtime evaluation order and visual stacking once saved.
   - **Cloning Actions**:
     - The `Clone` menu item (`btn-clone-action-${index}`) inserts a copy of the action directly after it (at `index + 1`) and re-indexes the actions after it. The copy keeps every field, including `predicate` and `isActive`.
     - Cloning changes only the unsaved form. It is saved with `Save Configuration`.
   - **Disabling Actions**:
     - The `Disable` menu item (`btn-toggle-action-${index}`) sets `isActive: false` on the action. On a disabled action the item reads `Enable`, and it removes the `isActive` key.
     - A missing `isActive` means the action is enabled. Older configurations without the field keep working unchanged.
     - At runtime, a disabled action is skipped as if its predicate were false. The configuration still matches and still shadows lower configurations.
     - Editing a disabled action keeps it disabled.
     - Disabling changes only the unsaved form. It is saved with `Save Configuration`.
   - **Deleting Actions**:
     - The `Delete` menu item (`btn-delete-action-${index}`, trash-can icon) removes the action.
     - Triggering delete removes that specific action from the array and re-indexes all subsequent actions.
     - Deleting an action does not discard unsaved edits on other actions or fields.

4. **Persistence & Lifecycle**:
   - Saving the configuration persists the updated, ordered `actions` array to `chrome.storage.local`.
   - Modifying actions broadcasts changes immediately via `chrome.storage.onChanged` to all open tabs, triggering real-time re-evaluation in active content scripts.
   - Reloading or re-opening the extension faithfully reconstructs the exact action list and ordering.

5. **UI Testability Identifiers (Stable Contract)**:
   - Actions List Container: `data-testid="section-actions-list"`
   - Add Action Button: `data-testid="btn-add-action"`
   - Action Type Selector: `data-testid="select-action-type"`
   - Action Card Item: `data-testid="action-item-${index}"`
   - Action Thumbnail: `data-testid="action-thumbnail-${index}"`
   - Action Type Label: `data-testid="action-type-badge-${index}"`
   - Action Color Text: `data-testid="action-swatch-${index}"`
   - Action Summary Text: `data-testid="action-summary-${index}"`
   - Action Condition Line (conditional actions only): `data-testid="action-conditional-${index}"`
   - Action Status Tag (enabled actions, Tab Context ready): `data-testid="action-status-${index}"`, with `data-state` `shows`, `hidden` or `invalid`
   - Action Condition Error (invalid predicates only): `data-testid="action-condition-error-${index}"`
   - Action Disabled Tag (disabled actions only): `data-testid="action-disabled-${index}"`
   - Action Menu Trigger (Edit icon): `data-testid="btn-action-menu-${index}"`
   - Action Menu Edit Item: `data-testid="btn-edit-action-${index}"`
   - Action Menu Clone Item: `data-testid="btn-clone-action-${index}"`
   - Action Menu Disable/Enable Item: `data-testid="btn-toggle-action-${index}"`
   - Action Menu Delete Item: `data-testid="btn-delete-action-${index}"`
   - Action Drag Handle (grip): `data-testid="action-drag-handle-${index}"`
   - Action Move Up Chevron (only while lifted): `data-testid="btn-move-up-action-${index}"`
   - Action Move Down Chevron (only while lifted): `data-testid="btn-move-down-action-${index}"`
   - Action Reorder Live Region: `data-testid="action-reorder-status"`
   - Action Form Save Button: `data-testid="btn-save-action"`
   - Action Form Cancel Button: `data-testid="btn-cancel-action"`

---

## 2. Configuration Schema (JSON)

An example configuration exhibiting multiple ordered actions:

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "configurations": [
    {
      "id": "config-prod-multi-action",
      "name": "Production Database Admin",
      "isActive": true,
      "triggers": [
        {
          "type": "domain",
          "pattern": "db-admin.prod.corp.net",
          "matchType": "exact"
        }
      ],
      "extractions": [],
      "transformations": [],
      "actions": [
        {
          "type": "page_border",
          "color": "#D32F2F",
          "width": "4px",
          "style": "solid",
          "pulse": true,
          "pulseDuration": 3
        },
        {
          "type": "banner",
          "position": "top",
          "color": "#D32F2F",
          "textColor": "#FFFFFF",
          "content": "CRITICAL: PRODUCTION DATABASE ACCESS"
        },
        {
          "type": "tab_title",
          "mode": "prefix",
          "text": "[PROD] "
        },
        {
          "type": "corner_badge",
          "corner": "top-right",
          "text": "LIVE DB",
          "color": "#B71C1C"
        }
      ]
    }
  ]
}
```

### JSON Compatibility Contract
- `actions` is an ordered array of action definitions (`Action[]`).
- The index in the `actions` array defines the execution and DOM rendering order:
  - `actions[0]` executes first, followed by `actions[1]`, `actions[2]`, etc.
- Legacy configurations with single action properties (e.g. `border`, `banners`, `cornerBadge`, `tabTitle`) or a single item in `actions` continue to parse and normalize into the canonical `actions` array without data loss.
- An empty array (`"actions": []`) is valid and indicates zero actions.
- `isActive` (optional boolean) switches one action off when `false`. A missing value means on.
- Action properties must conform to their respective action type schemas (`page_border`, `banner`, `tab_title`, `corner_badge`, `diagonal_banner`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @actions @ordering
Feature: Multiple Actions Configuration and Sequential Ordering
  As an extension user
  I want to add, edit, and reorder multiple actions on a configuration
  So that all configured actions execute predictably in JSON order on matched web environments

  Scenario: Add multiple actions when creating a new configuration
    Given the user is on the "view-add-config" form
    When the user enters name "Staging Environment" and domain "staging.app.net"
    And clicks the "btn-add-action" button
    And selects action type "page_border" with color "#FF0000" and width "4px"
    And clicks "btn-save-action"
    And clicks the "btn-add-action" button again
    And selects action type "banner" with position "top" and content "STAGING"
    And clicks "btn-save-action"
    Then the action list "section-actions-list" must display 2 actions
    And "action-item-0" must display type badge "page_border"
    And "action-item-1" must display type badge "banner"
    When the user clicks "btn-save-config"
    Then the saved configuration must contain an "actions" array with 2 items in that order

  Scenario: Edit an existing action in a configuration
    Given an existing configuration "Prod Guard" with actions:
      | Index | Type        | Color   | Content  |
      | 0     | page_border | #FF0000 |          |
      | 1     | banner      | #FF0000 | OLD TEXT |
    When the user edits the configuration in the UI
    And opens the menu "btn-action-menu-1"
    And clicks "btn-edit-action-1"
    And updates the banner content to "NEW PRODUCTION TEXT"
    And clicks "btn-save-action"
    And clicks "btn-save-config"
    Then the stored configuration must retain 2 actions
    And action 1 must have content "NEW PRODUCTION TEXT"
    And action 0 must remain unchanged with type "page_border"

  Scenario: Save Configuration does not drop an invalid action in the open editor
    Given an existing configuration "Prod Guard" with actions:
      | Index | Type        | Color   | Content  |
      | 0     | page_border | #FF0000 |          |
      | 1     | banner      | #FF0000 | OLD TEXT |
    When the user edits the configuration in the UI
    And opens the menu "btn-action-menu-1"
    And clicks "btn-edit-action-1"
    And clears the banner text
    And clicks "btn-save-config"
    Then "view-add-config" must still be visible
    And "error-banner-text" must be visible
    And "error-config-general" must read "Fix the open action before you save: Banner text is required"
    And the stored action 1 must still have content "OLD TEXT"
    When the user enters the banner text "NEW TEXT"
    And clicks "btn-save-config"
    Then the stored action 1 must have content "NEW TEXT"

  Scenario: Save Configuration does not drop an invalid new action
    Given an existing configuration with 1 page_border action
    When the user clicks "btn-add-action"
    And selects action type "tab_title" and leaves the tab text empty
    And clicks "btn-save-config"
    Then "view-add-config" must still be visible
    And "error-tab-text" must be visible
    And the stored configuration must still have 1 action

  Scenario: Reorder actions shifts JSON array order
    Given an existing configuration with actions in order:
      | Index | Type        | Color   |
      | 0     | page_border | #FF0000 |
      | 1     | banner      | #0000FF |
      | 2     | tab_title   | #00FF00 |
    When the user edits the configuration in the UI
    And clicks "action-drag-handle-0" to lift the first action
    And clicks "btn-move-down-action-0"
    And presses Enter to drop it
    Then "action-item-0" must now display type "banner"
    And "action-item-1" must now display type "page_border"
    And "action-item-2" must remain type "tab_title"
    When the user clicks "btn-save-config"
    Then the stored JSON "actions" array must have items in order:
      | Index | Type        |
      | 0     | banner      |
      | 1     | page_border |
      | 2     | tab_title   |

  Scenario: Reorder controls follow the Reorderable List pattern
    Given a configuration with 2 actions in the action list
    Then "action-drag-handle-0" and "action-drag-handle-1" must be visible
    And no "btn-move-up-action-0" element must exist
    When the user lifts action 0 with "action-drag-handle-0"
    Then "btn-move-up-action-0" must be disabled
    And "btn-move-down-action-0" must be enabled
    When the user presses Escape and lifts action 1 with "action-drag-handle-1"
    Then "btn-move-up-action-1" must be enabled
    And "btn-move-down-action-1" must be disabled

  Scenario: Reordering actions does not save until the configuration is saved
    Given an existing configuration with 2 actions
    When the user lifts action 0, presses ArrowDown and presses Enter
    Then storage must still hold the original action order
    When the user clicks "btn-save-config"
    Then storage must hold the new action order

  Scenario: Delete a single action from multiple configured actions
    Given a configuration with actions:
      | Index | Type        |
      | 0     | page_border |
      | 1     | banner      |
      | 2     | tab_title   |
    When the user opens the menu "btn-action-menu-1"
    And clicks "btn-delete-action-1"
    Then the action list must display 2 actions
    And "action-item-0" must be type "page_border"
    And "action-item-1" must be type "tab_title"
    When the user clicks "btn-save-config"
    Then the stored configuration "actions" array must contain 2 items

  Scenario: The edit icon opens the action menu on hover and on click
    Given a configuration with 1 action in the action list
    Then "action-item-0" must show "btn-action-menu-0" with the Edit icon
    And "action-item-0" must not show a top-level "btn-delete-action-0" button
    When the user hovers over "btn-action-menu-0"
    Then the menu must list "Edit", "Clone", "Disable" and "Delete" in that order
    When the pointer leaves the trigger and the menu
    Then the menu must close
    When the user clicks "btn-action-menu-0"
    Then the menu must open and stay open

  Scenario: Clone an action
    Given a configuration with actions:
      | Index | Type        |
      | 0     | page_border |
      | 1     | banner      |
    When the user opens the menu "btn-action-menu-0" and clicks "btn-clone-action-0"
    Then the action list must display 3 actions
    And "action-item-0" and "action-item-1" must be type "page_border"
    And "action-item-2" must be type "banner"
    When the user clicks "btn-save-config"
    Then the stored "actions" array must contain 3 items with the copy at index 1

  Scenario: Disable and enable an action
    Given a matched configuration with actions:
      | Index | Type   | Content |
      | 0     | banner | ONE     |
      | 1     | banner | TWO     |
    When the user opens the menu "btn-action-menu-0" and clicks "btn-toggle-action-0"
    Then "action-disabled-0" must be visible
    And the menu item "btn-toggle-action-0" must read "Enable"
    When the user clicks "btn-save-config"
    Then the stored action 0 must have "isActive": false
    And the matched page must show the banner "TWO" and not the banner "ONE"
    When the user enables action 0 again and saves
    Then the stored action 0 must not have an "isActive" key

  Scenario: Multiple actions execute concurrently on matched page in configured order
    Given a matched configuration with actions configured in order:
      | Index | Type        | Config                                      |
      | 0     | page_border | color: #D32F2F, width: 4px                  |
      | 1     | banner      | position: top, content: "PRODUCTION LIVE"   |
      | 2     | tab_title   | mode: prefix, text: "[PROD] "               |
    When the page content script evaluates the configuration
    Then all 3 actions must execute on the page
    And the Shadow DOM host must contain the page border element with testid "indicator-border"
    And the Shadow DOM host must contain the banner element with testid "indicator-banner-top"
    And the browser tab title must begin with "[PROD] "

  Scenario: Sequential application of multiple tab title actions
    Given a matched configuration with tab title actions in order:
      | Index | Type      | Mode   | Text       |
      | 0     | tab_title | prefix | [PROD]     |
      | 1     | tab_title | suffix |  - CLUSTER |
    And the original document title is "Dashboard"
    When the actions are applied in order
    Then the final document title must be "[PROD] Dashboard - CLUSTER"

  Scenario: Action cards show the condition as a sentence and the status on this tab
    Given the active tab is "http://state.labeler.test/?local.env=prod&local.role=viewer"
    And a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the localStorage keys "env", "role" and "debug" into "ENV", "ROLE" and "DEBUG"
    And the form has actions:
      | Index | Type        | Predicate                            | isActive |
      | 0     | tab_title   |                                      | true     |
      | 1     | page_border | $ENV == 'prod' and $ROLE != 'admin'  | true     |
      | 2     | banner      | $DEBUG                               | true     |
      | 3     | corner_badge| $REGOIN contains 'eu'                | true     |
      | 4     | banner      | $ENV == 'prod'                       | false    |
    When the Tab Context is ready
    Then "action-status-0" must have data-state "shows"
    And "action-conditional-0" must not exist
    And "action-conditional-1" must contain "ENV is \"prod\" and ROLE is not \"admin\""
    And "action-status-1" must have data-state "shows"
    And "action-status-2" must have data-state "hidden"
    And "action-status-3" must have data-state "invalid"
    And "action-condition-error-3" must contain "$REGOIN is not declared"
    And "action-status-4" must not exist
    And "action-disabled-4" must be visible

  Scenario: A complex condition shows as a formula
    Given an action with the predicate "$ENV == 'prod' and $ROLE == 'admin' or $DEBUG"
    Then its condition line must show "$ENV == 'prod' and $ROLE == 'admin' or $DEBUG" in a monospace font

  Scenario: No status without tab values
    Given the active tab is "chrome://extensions"
    And a configuration form with a conditional action at index 0
    Then "action-status-0" must not exist
    And "action-conditional-0" must be visible
```
