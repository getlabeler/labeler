# Specification: 06.6 - Action Variable Syntax Help & Quick-Insert Chips

The **Action Variable Syntax Help** guides rule authors on how to inject extracted and transformed variable values into action text using the `{{$NAME}}` interpolation syntax (`specs/02-extract/spec.md`, `specs/04-action/spec.md`). It pairs a compact info tooltip beside each interpolated text field's label with clickable quick-insert chips directly under the input.

- Interpolation engine: `specs/04-action/spec.md` and `specs/02-extract/spec.md`.
- Live action previews: `specs/06-user-interface/tab-context/spec.md` rule 10.
- Action editor and action list: `specs/06-user-interface/multiple-actions/spec.md`.
- Condition Workbench (uses `$NAME` without braces): `specs/06-user-interface/condition-workbench/spec.md`.
- Design-system tokens: `specs/06-user-interface/design-system/dropdown-menu/spec.md`.
- Wireframe: `wireframes/variable-syntax-tooltip/variant-a3-tooltip-with-chips.html` ("Variant A3: Label Tooltip + Quick-Insert Chips"). Where this spec differs from the wireframe, the spec wins.

---

## 1. Functional Requirements

1. **Covered Action Text Inputs**:
   - The variable syntax tooltip and quick-insert chips appear on every Stage 4 Action Editor text input whose stored text supports `{{$NAME}}` interpolation:

     | Action Type | Field Label | Input Test ID |
     |---|---|---|
     | `banner` | `Banner Text` | `input-banner-text` |
     | `tab` / `tab_title` | `Tab Text / Name` | `input-tab-text` |
     | `corner_badge` | `Badge Text` | `input-badge-text` |
     | `diagonal_banner` | `Banner Text` | `input-diagonal-text` |

   - They do **not** appear on `page_border` (no text field) or on non-interpolated action fields (colors, fonts, numeric dimensions, corners, positions, modes).
   - Existing input `placeholder` attributes stay unchanged (including `e.g. LIVE DB` for Corner Badge and `e.g. PROD {{$ENV}}` for Diagonal Banner).

2. **Label Info Tooltip Trigger**:
   - A compact circular button (`btn-variable-syntax-help`, `type="button"`) sits inline beside the `<label>` of each covered text input, directly after the required `*` indicator.
   - The button displays `?` (or an info glyph), has the accessible name `Variable syntax help`, and never submits the configuration form.
   - The button sets `aria-expanded="true"` while the tooltip is open and `aria-expanded="false"` while closed. While open, it references the tooltip element with `aria-describedby`.
   - When closed, the trigger adds no vertical height to the form.

3. **Tooltip Open, Pin, and Close Behavior**:
   - The tooltip starts **closed** when the Action Editor opens and resets to closed if the user changes the Action Type.
   - **Hover**: Moving the pointer onto the trigger opens the tooltip. Leaving both the trigger and the tooltip closes it after a short grace delay (up to 200 ms) unless it is pinned open by click.
   - **Keyboard focus**: Moving keyboard focus to the trigger opens the tooltip. Moving focus outside the trigger and tooltip closes it unless it is pinned open.
   - **Click / Enter / Space**: Activating the trigger toggles a pinned-open state. If hover already opened the tooltip, clicking the trigger pins it open instead of closing it immediately. While pinned, it stays open until the user activates the trigger again, clicks outside the trigger and tooltip, or presses `Escape`.
   - **Escape**: Pressing `Escape` while the tooltip is open closes it, calls `preventDefault()` so parent views do not close, and returns focus to the trigger if focus was inside the tooltip or on the trigger.
   - **Single open instance**: At most one variable syntax tooltip is open at a time.

4. **Tooltip Content (Context-Aware)**:
   - The tooltip container (`tooltip-variable-syntax`) has `role="tooltip"`.
   - **Header**: Title `Insert variable values` and a monospace syntax badge `{{$VAR}}`.
   - **Body**: Plain-language explanation:
     `Wrap any variable name in {{$NAME}} to insert its live value into this text.`
     (`{{$NAME}}` renders in a monospace font with ligatures off.)
   - **Footer (adapts to the draft configuration's declared variables)**:
     - When the draft declares **one or more variables**:
       `Missing variables show as blank. Conditions below use $NAME without braces.`
     - When the draft declares **no variables**:
       `Add an extraction in Stage 2 to declare variables first.`
   - **Privacy**: The tooltip never displays live page values read from cookies, web storage, or meta tags (`specs/06-user-interface/tab-context/spec.md` §1.6).

5. **Tooltip Positioning & Theme Styling**:
   - The tooltip anchors directly below the field's label row and spans the width of the field container (`left: 0; right: 0`), so it never clips or causes horizontal overflow inside the narrow Chrome side panel.
   - The tooltip reads the shared design-system CSS tokens (`--menu-bg`, `--menu-border`, `--menu-shadow`, `--text-main`, `--text-muted`, `--text-dim`, `--green-light`, `--green-border`, `--green-text`, `--font-mono`). It never hard-codes light-only or dark-only colors and renders cleanly in both light and dark themes.

6. **Quick-Insert Variable Chips**:
   - Placed directly beneath the covered text input (and beneath any required-field validation error message for that input, so validation errors stay visually attached to the input).
   - **Visibility**:
     - Rendered **only** when the draft configuration declares at least one variable (the combined, deduplicated list of Stage 2 extraction targets and Stage 3 transformation targets, in declaration order).
     - Omitted from the DOM when no variables are declared.
   - **Presentation**:
     - Container (`action-variable-chips`) starts with the label `Insert:`, followed by one compact button (`type="button"`, `btn-insert-action-variable-<NAME>`) for each declared variable in declaration order.
     - Each chip displays `{{$NAME}}` in a monospace font with ligatures off, and has the accessible name `Insert {{$NAME}}`.
     - Chips wrap cleanly across lines inside the side panel without horizontal scrolling.

7. **Token Insertion Behavior**:
   - Activating a chip (click, `Enter`, or `Space`) inserts the literal token `{{$NAME}}` into the active text input:
     - When the input has a selection range (`selectionStart !== selectionEnd`), the token replaces the selected text.
     - When the input has a caret position, the token inserts at the caret.
     - When the input has not been focused yet, the token appends to the end of the current text.
   - **No automatic spaces**: Unlike Formula mode in the Condition Workbench, insertion never prepends or appends extra spaces, because action text commonly embeds tokens inside punctuation or prefixes (for example `[{{$ENV}}]`, `{{$TENANT}}-prod`, or `({{$ROLE}})`).
   - **Post-insertion state**:
     - Focus returns to the text input with the caret placed immediately after the inserted `{{$NAME}}` token.
     - Any active required-text validation error on that input clears immediately (identical to typing).
     - The action's live preview updates immediately, resolving the token with Tab Context values when Tab Context is `ready` (`specs/06-user-interface/tab-context/spec.md` rule 10).
     - The draft and saved action text always store the literal `{{$NAME}}` token, never its resolved preview value.

8. **Live Synchronization with Earlier Pipeline Stages**:
   - Adding, renaming, or removing an extraction in Stage 2 or a transformation target in Stage 3 immediately updates the quick-insert chips list and the tooltip's context-aware footer while the Action Editor remains open, without discarding typed action text.

9. **Accessibility & Keyboard Navigation**:
   - Keyboard focus order within the field is logical: tooltip trigger (`?`) → text input → quick-insert chips.
   - Every interactive control (`btn-variable-syntax-help` and each `btn-insert-action-variable-<NAME>`) shows a visible focus ring (`2px solid --orange-accent`) on `:focus-visible`.
   - The tooltip does not trap keyboard focus.
   - Activating the tooltip trigger or any chip never triggers form submission.

10. **UI Testability Identifiers (Stable Contract)**:
    - Tooltip trigger button: `data-testid="btn-variable-syntax-help"`
    - Tooltip popover element: `data-testid="tooltip-variable-syntax"`
    - Quick-insert chips container: `data-testid="action-variable-chips"`
    - Per-variable insert chip: `data-testid="btn-insert-action-variable-<NAME>"` (distinct from Condition Workbench Formula mode's `btn-insert-variable-<NAME>`, so both can coexist in the open Action Editor without duplicate test IDs)

11. **Storybook Coverage**:
    - The reusable tooltip atom has a CSF3 story showing closed and open states in both light and dark themes.
    - Action Editor stories demonstrate the variable syntax tooltip and quick-insert chips both with declared variables and with no declared variables.

---

## 2. Configuration Schema (JSON)

This feature is purely an editor authoring aid. It adds **no configuration fields**, **no schema changes**, and **no storage keys**.

Inserted tokens are stored verbatim in the existing `text` and `content` string fields of actions:

```json
{
  "actions": [
    {
      "type": "banner",
      "position": "top",
      "color": "#dc2626",
      "content": "Signed in as {{$ROLE}} ({{$ENV}})"
    },
    {
      "type": "tab_title",
      "mode": "prefix",
      "text": "[{{$ENV}}] "
    },
    {
      "type": "corner_badge",
      "corner": "top-right",
      "text": "{{$ENV}} DB",
      "color": "#b71c1c"
    },
    {
      "type": "diagonal_banner",
      "corner": "top-right",
      "content": "PROD {{$ENV}}",
      "color": "#dc2626"
    }
  ]
}
```

### JSON Compatibility Contract
- Existing configurations load and save identically without migration.
- Tokens inserted via quick-insert chips are persisted as literal `{{$NAME}}` substrings inside the action's existing text/content fields, trimmed only at the outer ends on save according to existing action save rules.
- Tooltip open/closed UI state is ephemeral and never persisted to storage.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @actions @variable-syntax-help
Feature: Action Variable Syntax Help Tooltip and Quick-Insert Chips
  As a rule creator
  I want inline help for {{$var}} syntax and one-click variable chips on action text fields
  So that I can inject declared variables accurately without memorizing or mistyping the braces

  Scenario Outline: Variable syntax help appears on every interpolated action text field
    Given the user is on the Add Configuration form
    And the user opens the Action Editor and selects action type "<actionType>"
    Then "btn-variable-syntax-help" must be visible
    And "tooltip-variable-syntax" must not be visible

    Examples:
      | actionType      |
      | banner          |
      | tab_title       |
      | corner_badge    |
      | diagonal_banner |

  Scenario: Variable syntax help does not appear on Page Border
    Given the user is on the Add Configuration form
    And the user opens the Action Editor and selects action type "page_border"
    Then "btn-variable-syntax-help" must not exist
    And "action-variable-chips" must not exist

  Scenario: Hover, click, and Escape control the variable syntax tooltip
    Given the user is editing a "banner" action on a configuration with declared variable "ENV"
    When the user hovers over "btn-variable-syntax-help"
    Then "tooltip-variable-syntax" must be visible
    And "tooltip-variable-syntax" must contain "{{$NAME}}"
    And "tooltip-variable-syntax" must contain "Missing variables show as blank"
    And "tooltip-variable-syntax" must contain "$NAME without braces"
    When the user clicks "btn-variable-syntax-help" to pin the tooltip open
    And moves the pointer away from the trigger and tooltip
    Then "tooltip-variable-syntax" must stay visible
    When the user presses "Escape"
    Then "tooltip-variable-syntax" must not be visible
    And the configuration form "view-add-config" must still be visible

  Scenario: Tooltip shows empty-state guidance and hides chips when no variables are declared
    Given the user is on the Add Configuration form with 0 extractions and 0 transformations
    And the user opens the Action Editor and selects action type "banner"
    Then "action-variable-chips" must not exist
    When the user clicks "btn-variable-syntax-help"
    Then "tooltip-variable-syntax" must be visible
    And "tooltip-variable-syntax" must contain "Add an extraction in Stage 2 to declare variables first."

  Scenario: Clicking a quick-insert chip inserts the literal token at the caret and updates preview
    Given the active tab is "http://state.labeler.test/?local.env=prod&local.role=admin"
    And a configuration form whose draft matches "state.labeler.test"
    And the draft declares variables "ENV" and "ROLE" in that order
    And the Tab Context is ready
    And the user opens the Action Editor and selects action type "banner"
    Then "action-variable-chips" must be visible
    And "btn-insert-action-variable-ENV" must display "{{$ENV}}"
    And "btn-insert-action-variable-ROLE" must display "{{$ROLE}}"
    When the user types "[]" into "input-banner-text"
    And places the caret between "[" and "]"
    And clicks "btn-insert-action-variable-ENV"
    Then "input-banner-text" must have value "[{{$ENV}}]"
    And "input-banner-text" must have focus
    And "preview-banner" must display "[prod]"
    When the user clicks "btn-save-action" and saves the configuration
    Then the stored banner action content must be "[{{$ENV}}]"

  Scenario: Clicking a quick-insert chip replaces selected text and clears a required-field error
    Given the user is editing a "corner_badge" action on a configuration with declared variable "ENV"
    And "input-badge-text" is empty
    When the user clicks "btn-save-action"
    Then "error-badge-text" must be visible
    When the user clicks "btn-insert-action-variable-ENV"
    Then "input-badge-text" must have value "{{$ENV}}"
    And "error-badge-text" must not exist
    When the user selects all text in "input-badge-text"
    And clicks "btn-insert-action-variable-ENV"
    Then "input-badge-text" must have value "{{$ENV}}"

  Scenario: Stage 2 extraction changes live-update the chips while the Action Editor is open
    Given the user is editing a "diagonal_banner" action with 0 declared variables
    Then "action-variable-chips" must not exist
    When the user adds a Stage 2 extraction assigning variable "REGION"
    Then "action-variable-chips" must become visible
    And "btn-insert-action-variable-REGION" must display "{{$REGION}}"

  Scenario: Existing placeholders and Formula mode variable buttons remain unaffected
    Given a configuration form declaring variable "ENV"
    And the user opens the Action Editor and selects action type "corner_badge"
    Then "input-badge-text" must have placeholder "e.g. LIVE DB"
    When the user opens "Only when…" in Formula mode
    Then "btn-insert-action-variable-ENV" must display "{{$ENV}}"
    And "btn-insert-variable-ENV" must display "$ENV"
    And each button must exist once
```
