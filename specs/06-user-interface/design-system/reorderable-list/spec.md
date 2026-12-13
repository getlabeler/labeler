# Specification: 06.D1 - Reorderable List (Design-System Pattern)

The **Reorderable List** is the single, project-wide interaction pattern for any list whose order matters. Every list in the side panel that lets the user change order MUST use this pattern. Feature specs that use it state "This list is a Reorderable List" and add only their own rules (row content, entity key, what a drop does).

The chosen interaction is **lift to move** (Option B). The alternatives that were evaluated are kept as clickable mockups in `wireframes/reorder-patterns/`.

## 1. Functional Requirements

1. **Scope and consumers**:
   - Current consumers:
     - Configurations in the Management View (`specs/06-user-interface/configuration-management/reordering/spec.md`). Entity: `config`, key: configuration `id`.
     - Actions in the Add/Edit Configuration form (`specs/06-user-interface/multiple-actions/spec.md`). Entity: `action`, key: array index.
   - Planned consumers (their specs are not changed yet): transformations (`specs/03-transform/`) and extractions (`specs/02-extract/`).
   - The pattern defines interaction, visual states, keyboard support, announcements and test identifiers. It does not define what a row contains.

2. **Row at rest**:
   - Each row shows one reorder control: the **grip** (drag handle, six-dot icon `⠿`) at the leading edge.
   - A row at rest shows no up/down chevrons and reserves no space for them.
   - The grip is a button. Its tooltip is `"Drag, or click to move with arrow keys"`. Its `aria-label` starts with the row label: `"Reorder <label>. Drag, or click to move with arrow keys"`.
   - The rest of the row keeps its own behavior (click to edit, toggles, menus). Only the grip starts a drag or a lift.

3. **Drag (pointer)**:
   - Pressing the grip and moving the pointer before release starts a native drag of that row.
   - The source row gets the `is-dragging` state (dimmed).
   - The row under the pointer gets the `is-drag-over` state, and a drop line shows the exact insert position between rows.
   - Releasing over a valid position is a **drop**: the row moves to that position.
   - Releasing outside the list, or pressing Escape during the drag, cancels: the order is unchanged.

4. **Lift to move (click and keyboard)**:
   - Clicking the grip without moving the pointer, or pressing Space or Enter while the grip has focus, **lifts** the row.
   - A lifted row gets the `is-lifted` state (raised shadow and accent outline), and the grip has `aria-pressed="true"`.
   - A lifted row shows:
     - An up chevron `˄` and a down chevron `˅`.
     - A hint chip: `"↑↓ move · Enter drop · Esc cancel"`.
   - While a row is lifted:
     - ArrowUp or the up chevron moves it one position up. ArrowDown or the down chevron moves it one position down.
     - Home moves it to the first position. End moves it to the last position.
     - Each step shows the new order in the list at once.
     - Enter, Space, a second click on the grip, a click outside the row, or focus leaving the row **drops** it at its current position.
     - Escape **cancels**: the row returns to the position it had when lifted, and nothing is committed.
   - Only one row is lifted at a time. Lifting another row first drops the currently lifted row.
   - Keyboard focus stays on the grip of the moved row after every step, drop and cancel.

5. **Boundaries**:
   - When the lifted row is first, the up chevron is disabled and ArrowUp and Home do nothing.
   - When the lifted row is last, the down chevron is disabled and ArrowDown and End do nothing.
   - A list with one row can still lift the row, but both chevrons are disabled.

6. **Commit contract**:
   - The pattern reports a move only on a drop, as one `from → to` change. A cancel, or a drop at the original position, reports nothing.
   - The consumer decides what a drop does (for example, save to storage at once, or update an unsaved form).
   - Intermediate steps while a row is lifted MUST NOT be committed by the consumer.

7. **Disabled state**:
   - A consumer can disable reordering for the whole list (for example, while a filter hides rows). Then grips are disabled, no row can be lifted or dragged, and the consumer shows a short reason near the list.

8. **Announcements (accessibility)**:
   - The list has one polite `aria-live` region.
   - It announces:
     - On lift: `"Lifted <label>, position N of M"`.
     - On each step: `"<label> moved to position N of M"`.
     - On drop: `"Dropped <label> at position N of M"`.
     - On cancel: `"Cancelled. <label> returned to position N of M"`.
   - `<label>` is a short row label supplied by the consumer (for example the configuration name or `"Action #2 Banner"`).

9. **Shared component**:
   - The pattern is implemented once, as a pure presentational `ReorderableList` organism. It takes the items, a row render function, a row label function, an optional disabled flag, and an `onReorder(from, to)` callback.
   - It never calls `chrome.*` or storage.
   - It has CSF3 stories for these states: `AtRest`, `Lifted`, `LiftedFirstRow` (up disabled), `LiftedLastRow` (down disabled), `Dragging`, `DragOver`, `Disabled`.

10. **UI Testability Identifiers (Stable Contract)**:
    - `<entity>` is the consumer's entity name. `<key>` is the consumer's row key.
    - Grip: `<entity>-drag-handle-<key>`
    - Up chevron (present only while lifted): `btn-move-up-<entity>-<key>`
    - Down chevron (present only while lifted): `btn-move-down-<entity>-<key>`
    - Live region: `<entity>-reorder-status`
    - States are exposed as classes on the row (`is-dragging`, `is-drag-over`, `is-lifted`) and as `aria-pressed` on the grip.

---

## 2. Configuration Schema (JSON)

The pattern adds no fields. Order is stored only as array position in the consumer's JSON array.

```json
{
  "schemaVersion": 1,
  "configurations": [
    { "id": "config-a", "name": "First in order", "triggers": [{ "type": "host", "pattern": "a.example.com" }] },
    { "id": "config-b", "name": "Second in order", "triggers": [{ "type": "host", "pattern": "b.example.com" }] }
  ]
}
```

### JSON Compatibility Contract
- Reordering changes only the position of items in an existing array (`configurations`, `actions`, and later `transformations`, `extractions`).
- No `order`, `index` or `priority` field is written. Items keep every property unchanged.
- Files exported before and after a reorder differ only in item order.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @design-system @reorder
Feature: Reorderable List pattern
  As an extension user
  I want one consistent way to change the order of items
  So that I can reorder any ordered list with mouse or keyboard

  Background:
    Given a Reorderable List with entity "item" and rows "A", "B", "C" in that order

  Scenario: Rows at rest show only the grip
    Then each row must show "item-drag-handle-<key>"
    And no "btn-move-up-item-<key>" or "btn-move-down-item-<key>" element must exist

  Scenario: Drag the grip to a new position
    When the user drags "item-drag-handle-C" above row "A"
    Then row "C" must show "is-dragging" during the drag
    And a drop line must show above row "A"
    When the user releases the pointer
    Then the order must be "C", "A", "B"
    And the consumer must receive exactly one move from 2 to 0

  Scenario: Only the grip starts a drag
    When the user presses on the body of row "A" and moves the pointer
    Then no drag must start
    And the order must stay "A", "B", "C"

  Scenario: Lift a row with a click
    When the user clicks "item-drag-handle-B" without moving the pointer
    Then row "B" must show "is-lifted"
    And "item-drag-handle-B" must have aria-pressed "true"
    And "btn-move-up-item-B" and "btn-move-down-item-B" must be visible
    And "item-reorder-status" must announce "Lifted B, position 2 of 3"

  Scenario: Move a lifted row with the keyboard and drop it
    Given row "B" is lifted
    When the user presses ArrowUp
    Then the order must show "B", "A", "C"
    And the consumer must not yet receive a move
    When the user presses Enter
    Then row "B" must no longer be lifted
    And the consumer must receive exactly one move from 1 to 0
    And focus must stay on "item-drag-handle-B"

  Scenario: Cancel a lift with Escape
    Given row "A" is lifted
    When the user presses ArrowDown twice
    And presses Escape
    Then the order must be "A", "B", "C"
    And the consumer must receive no move
    And "item-reorder-status" must announce "Cancelled. A returned to position 1 of 3"

  Scenario: Home and End jump to the ends
    Given row "B" is lifted
    When the user presses End
    Then the order must show "A", "C", "B"
    When the user presses Home
    Then the order must show "B", "A", "C"

  Scenario: Chevrons are disabled at the boundaries
    When the user lifts row "A"
    Then "btn-move-up-item-A" must be disabled
    And "btn-move-down-item-A" must be enabled
    When the user drops row "A" and lifts row "C"
    Then "btn-move-down-item-C" must be disabled

  Scenario: Click outside drops the lifted row
    Given row "C" is lifted
    When the user clicks the up chevron "btn-move-up-item-C"
    And clicks outside the list
    Then the order must be "A", "C", "B"
    And the consumer must receive exactly one move from 2 to 1

  Scenario: Lifting a second row drops the first
    Given row "A" is lifted and moved to position 2
    When the user clicks "item-drag-handle-C"
    Then the consumer must receive a move from 0 to 1
    And row "C" must be lifted
    And row "A" must not be lifted

  Scenario: Drop at the original position reports nothing
    Given row "B" is lifted
    When the user presses ArrowUp and then ArrowDown
    And presses Enter
    Then the consumer must receive no move

  Scenario: Reordering disabled by the consumer
    Given the consumer disables reordering
    Then every "item-drag-handle-<key>" must be disabled
    And clicking "item-drag-handle-A" must not lift row "A"
```
