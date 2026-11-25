# Specification: 06.5 - Condition Workbench (Conditional Action Editor)

The **Condition Workbench** is the part of the action editor where the user decides when an action shows. It replaces the single `Run only when (optional)` text input. It has two editing modes on one stored value: a **Visual** mode with rows of plain-language tests, and a **Formula** mode for the full predicate language. A live result tells the user if the action shows on the current tab, and why.

- Language and evaluation: `specs/04-action/predicates/spec.md`. The workbench uses the engine parser and evaluator. It never has its own parser or evaluator.
- Live values: `specs/06-user-interface/tab-context/spec.md`.
- Action list: `specs/06-user-interface/multiple-actions/spec.md`.
- Wireframe: `wireframes/conditional-actions/option-d-unified-workbench.html` ("Unified Hybrid Workbench"). Section 4 lists where this spec differs from the wireframe. The spec wins.

UI text says **condition**. The JSON field stays `predicate` (`glossary.md` §1).

## 1. Functional Requirements

1. **Place in the action editor**:
   - The workbench (`section-action-condition`) is the last section of the action editor, after the options of the action type and before the `Cancel` and `Save action` buttons.
   - Its title is `Show this action`.

2. **Always or Only when**:
   - A two-option switch (a radio group) selects the mode: `Always` (`btn-condition-always`) or `Only when…` (`btn-condition-only-when`).
   - A new action starts on `Always`. An action with a non-empty `predicate` opens on `Only when…`.
   - When the user selects `Only when…` and the condition is empty, the Visual mode opens with one new row, as `+ Add condition` makes it (rule 4).
   - On `Always`, the workbench shows only the switch and the result line `No condition. This action shows on every page where the configuration applies.`
   - A switch to `Always` keeps the condition in the editor until the editor closes, so a switch back to `Only when…` restores it. A save on `Always` omits the `predicate` key.
   - A save on `Only when…` with no rows (Visual) or an empty formula (Formula) also omits the `predicate` key. The action is then unconditional.
   - When the draft configuration declares no variables, `Only when…` shows the message `A condition tests a variable. Add an extraction first.` (`condition-no-variables`) in place of the editor. The Formula tab stays available, so the user can still see and fix an imported predicate.

3. **Visual and Formula modes**:
   - Two tabs select the mode: `Visual` (`tab-condition-visual`) and `Formula` (`tab-condition-formula`).
   - Both tabs edit one value: the predicate text.
   - When the editor opens, it shows `Visual` if the predicate can be shown as rows (rule 5), otherwise `Formula`. A new condition starts in `Visual`.
   - The editor does not remember the mode between editor sessions. The mode is not stored in the configuration.
   - **Visual to Formula**: each change in a row writes the canonical text of all rows (rule 6) to the predicate at once. A row that has an empty value or too few list items (rule 4, row validation) is not written. A switch to the `Formula` tab removes such rows.
   - **Formula to Visual**: when the user selects the `Visual` tab, the editor builds the rows from the parsed predicate.
   - When the formula has a syntax error, or cannot be shown as rows, the `Visual` tab is disabled. A notice (`notice-condition-visual-unavailable`) says why: `Fix the formula to use the visual editor.` or `This condition uses grouping that the visual editor cannot show. Edit it as a formula.`
   - A change of tab with no edit never changes the predicate text. The formula keeps the spaces, quotes and parentheses that the user typed until a Visual row changes.

4. **Visual mode**:
   - **Join**: a select (`select-condition-join`) above the rows: `all of these are true` (`and`), `any of these is true` (`or`). With exactly 2 rows, a third option is available: `only one of these is true` (`xor`). With more than 2 rows, the `xor` option is not available, because `xor` of 3 or more tests is not "exactly one".
   - **Rows**: each row (`condition-row-<i>`) has:
     - A variable select (`select-condition-variable-<i>`) with the declared variables of the draft, in declaration order. Each option shows the name and, when the Tab Context is ready, its value on this tab, for example `$ENV · "prod"`, `$REGION · empty`, `$DEBUG · missing`.
     - A test select (`select-condition-test-<i>`) with the tests of rule 6.
     - A value input (`input-condition-value-<i>`) for the tests that need a value. The input is hidden for the tests that need no value.
     - A list input for `is one of` and `is not one of`: each value is one item (`condition-value-item-<i>-<j>`). Enter adds the typed text as an item. A paste with line breaks adds one item for each line. Values can contain commas and quotes.
     - A remove button (`btn-remove-condition-<i>`, accessible name `Remove condition <n>`).
   - `+ Add condition` (`btn-add-condition`) adds a row with the first declared variable, the test `is` and an empty value, and moves focus to its value input.
   - The removal of the last row leaves an empty Visual editor. It does not switch to `Always`.
   - **Values are literal**: the value is compared as typed, with case and spaces. The help text under the rows says `Values are case-sensitive.`
   - **Row validation**: a row error (`error-condition-row-<i>`) shows when:
     - A test that needs a value has an empty value: `Type a value, or use "is empty".`
     - `is one of` or `is not one of` has fewer than 2 items: `Add a second value, or use "is".`
     - The variable is no longer declared (for example, its extraction was deleted): `$<NAME> is not declared. Choose another variable.`
   - A row error blocks `Save action` and `Save Configuration`, in the same way as an invalid predicate does today (`specs/06-user-interface/multiple-actions/spec.md`, Saving with the Action Editor Open).

5. **What the Visual mode can show**: a predicate can be shown as rows when its parsed form is one of these:
   - One row form (rule 6).
   - Two or more row forms joined by one operator: all `and`, or all `or`.
   - Exactly two row forms joined by `xor`.
   - Recognition uses the parsed predicate, not the text. So double quotes, extra parentheses, keyword case and line breaks do not matter.
   - Inside an `and` or `xor` join, an `or` of two or more `==` tests on the same variable with string values is one `is one of` row. Inside an `or` join, each `==` test is its own `is` row. Both readings have the same result.
   - All other forms are Formula only, for example a variable compared to a variable, a comparison with no variable, mixed joins (`a and b or c`), `not` around anything that is not the inner part of a row form (`does not contain`, `is not one of`, `is missing`), and `xor` with 3 or more parts.

6. **Tests and canonical text**:

   | Test (UI label) | Needs a value | Canonical text | True when |
   |---|---|---|---|
   | `is` | yes | `$V == 'x'` | `$V` is the string `x` |
   | `is not` | yes | `$V != 'x'` | `$V` is not `x`, also when missing |
   | `contains` | yes | `$V contains 'x'` | `$V` has `x` inside |
   | `does not contain` | yes | `not ($V contains 'x')` | `$V` does not have `x` inside, also when missing |
   | `is one of` | 2 or more items | `($V == 'a' or $V == 'b')` | `$V` is one of the items |
   | `is not one of` | 2 or more items | `not ($V == 'a' or $V == 'b')` | `$V` is none of the items, also when missing |
   | `has a value` | no | `$V` | `$V` is set and not empty |
   | `is empty` | no | `$V == ''` | `$V` is `""` |
   | `is missing` | no | `not defined $V` | `$V` is `undefined` |
   | `is present` | no | `defined $V` | `$V` is set, also when empty |

   - The rows are joined with ` and `, ` or ` or ` xor ` in row order.
   - Strings use single quotes. A backslash in a value is written `\\`, and a single quote is written `\'`.
   - The canonical text of a single `is one of` row keeps its parentheses.
   - The help text of the test select explains the three tests that are easy to confuse: `has a value` (set and not empty), `is empty` (set to empty text), `is missing` (not set at all).

7. **Suggestions**:
   - When the Tab Context is ready, the Visual mode shows up to 4 suggestions (`condition-suggestion-<NAME>`) under the title `Match pages like this one`.
   - There is one suggestion for each declared variable, in declaration order: `$NAME is "<value>"` for the state `value`, `$NAME is empty` for `empty` and `$NAME is missing` for `missing`.
   - A click adds the suggestion as a row. If the only row is a new row with an empty value, the suggestion replaces it.
   - There are no suggestions when the Tab Context is not ready.

8. **Formula mode**:
   - **Input**: a multi-line text area (`input-action-predicate`, label `Condition formula`) in a monospace font with ligatures off. It wraps long lines. Line breaks are allowed. Leading and trailing spaces are removed on save.
   - **Syntax colors**: variables, strings, keywords (`and`, `or`, `xor`, `not`, `defined`, `contains`), operators (`==`, `!=`) and parentheses have different colors. The colored layer is decorative (`predicate-highlight`, `aria-hidden`). When the caret is next to a parenthesis, the editor marks the matching parenthesis.
   - **Errors**: the editor marks the error span from `specs/04-action/predicates/spec.md` rule 8 with a wavy underline in the danger color. An empty span shows a marker at the end of the text. Each undeclared variable gets the same mark. The message shows in `error-action-predicate`, which the text area references with `aria-describedby`.
   - **Variable buttons**: under the input, one button for each declared variable (`btn-insert-variable-<NAME>`), with its value hint from the Tab Context (`"prod"`, `empty`, `missing`, or none). A click inserts `$NAME` at the caret, with a space before it when the character before the caret is not a space or `(`, and returns focus to the input.
   - **Variable suggestions**: when the user types `$` and letters, a list (`predicate-suggestions`) shows the declared variables that start with those letters (case-insensitive). ArrowDown and ArrowUp move in the list, Enter or Tab inserts the selected name, Escape closes the list. The list uses the menu style of `specs/06-user-interface/design-system/dropdown-menu/spec.md`.
   - **Help**: a closed section `How to write a condition` (`help-action-predicate`) shows a table of the language: `==`, `!=`, `contains`, `$V` (has a value), `$V == ''` (is empty), `not defined $V` (is missing), `and`, `or`, `xor`, `not` and `( )`. It says that values are case-sensitive and that a missing value is equal to no text.

9. **Live result**:
   - A result line (`condition-result`, `aria-live="polite"`) under the editor shows the result for the current tab. Its `data-state` is one of:

     | `data-state` | When | Text |
     |---|---|---|
     | `always` | Mode `Always`, or an empty condition | `No condition. This action shows on every page where the configuration applies.` |
     | `shows` | The condition is true | `Shows on this tab.` and the deciding clause |
     | `hidden` | The condition is false | `Hidden on this tab.` and the deciding clause |
     | `invalid` | Syntax error, undeclared variable or row error | `Never shows. <problem>` |
     | `disabled` | The action has `isActive: false` | `This action is disabled. It does not show on any page.` |
     | `unknown` | The condition reads a variable that has no value: the Tab Context is `loading`, `no-match` or `unavailable`, and the variable has no set test value (rule 10) | The Tab Context text, then `Set test values to try the condition.` |

   - When more than one state applies, the first state in this order wins: `disabled`, `always`, `invalid`, `unknown`, then `shows` or `hidden`. This is the same order as the action outcome (`specs/04-action/predicates/spec.md` rule 9).
   - The deciding clause comes from `specs/04-action/predicates/spec.md` rule 10. It shows as its source text and the values it reads, for example `False: $ROLE == 'admin' ($ROLE is "viewer")` or `False: $DEBUG ($DEBUG is missing)`.
   - The result is computed in the side panel with the engine evaluator, the Tab Context values and the test values (rule 10). It changes no more than 150 ms after the last edit.
   - The result line also holds the Tab Context status (`tab-context-status`) and the refresh button (`btn-refresh-tab-context`).
   - When test values are set, the text starts with `With test values:`.

10. **Test values**:
    - A closed section `Test values` (`section-test-values`) under the result line lets the user try the condition with other values. It does not change the page.
    - It has one row (`test-value-row-<NAME>`) for each declared variable. Each row has:
      - The name and the tab value (or `no tab value`).
      - A select (`select-test-value-state-<NAME>`): `From tab` (the default), `Text`, `Empty`, `Missing`.
      - A text input (`input-test-value-<NAME>`), enabled only for `Text`.
    - A test value is **set** when its state is not `From tab`.
    - When the Tab Context is not `ready`, a `From tab` variable has no value. The result is then `unknown` if the condition reads such a variable. When the condition reads only variables with set test values, the result is computed.
    - `Reset` (`btn-reset-test-values`) sets all rows back to their default.
    - Test values are never saved and are not part of the configuration. They are discarded when the action editor closes. They change only the result line of this editor, not the action cards.

11. **Saving**:
    - The workbench writes only the `predicate` field of the action. All other fields are unchanged.
    - An invalid formula or a row error blocks the save. The rules and messages of `specs/06-user-interface/multiple-actions/spec.md` (Saving with the Action Editor Open) apply without change.
    - A predicate that was imported and that the user does not edit is saved byte for byte.

12. **Accessibility and keyboard**:
    - The `Always` / `Only when…` switch and the `Visual` / `Formula` tabs are reachable with Tab and change with the arrow keys.
    - Each select and input has a visible label or an accessible name that includes the row number.
    - Focus is always visible. Colors are not the only signal: a syntax error also has a message, and each result has its text.

13. **UI Testability Identifiers (Stable Contract)**:
    - Workbench section: `data-testid="section-action-condition"`
    - Always option: `data-testid="btn-condition-always"`
    - Only when option: `data-testid="btn-condition-only-when"`
    - No variables message: `data-testid="condition-no-variables"`
    - Visual tab: `data-testid="tab-condition-visual"`
    - Formula tab: `data-testid="tab-condition-formula"`
    - Visual unavailable notice: `data-testid="notice-condition-visual-unavailable"`
    - Join select: `data-testid="select-condition-join"`
    - Condition row: `data-testid="condition-row-<i>"`
    - Row variable select: `data-testid="select-condition-variable-<i>"`
    - Row test select: `data-testid="select-condition-test-<i>"`
    - Row value input: `data-testid="input-condition-value-<i>"`
    - Row list item: `data-testid="condition-value-item-<i>-<j>"`
    - Row remove button: `data-testid="btn-remove-condition-<i>"`
    - Row error: `data-testid="error-condition-row-<i>"`
    - Add condition button: `data-testid="btn-add-condition"`
    - Suggestion: `data-testid="condition-suggestion-<NAME>"`
    - Formula input (unchanged ID): `data-testid="input-action-predicate"`
    - Formula colored layer: `data-testid="predicate-highlight"`
    - Formula error (unchanged ID): `data-testid="error-action-predicate"`
    - Formula help (unchanged ID): `data-testid="help-action-predicate"`
    - Insert variable button: `data-testid="btn-insert-variable-<NAME>"`
    - Variable suggestion list: `data-testid="predicate-suggestions"`
    - Result line: `data-testid="condition-result"` (with `data-state`)
    - Test values section: `data-testid="section-test-values"`
    - Test value row: `data-testid="test-value-row-<NAME>"`
    - Test value state select: `data-testid="select-test-value-state-<NAME>"`
    - Test value input: `data-testid="input-test-value-<NAME>"`
    - Test values reset: `data-testid="btn-reset-test-values"`
    - `<i>` and `<j>` are 0-based. `<NAME>` is the variable name without `$`.

---

## 2. Configuration Schema (JSON)

The workbench adds no fields. It reads and writes the existing optional `predicate` string of an action (`specs/04-action/predicates/spec.md` §2). The mode (Visual or Formula) and the test values are not stored.

The Visual rows below:

| Join | Variable | Test | Value |
|---|---|---|---|
| all of these are true | `$ENV` | is one of | `prod`, `staging` |
| | `$ROLE` | is not | `admin` |

are saved as:

```json
{
  "type": "banner",
  "position": "top",
  "color": "#D32F2F",
  "content": "PRODUCTION ({{$ROLE}})",
  "predicate": "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'"
}
```

### JSON Compatibility Contract
- An action without `predicate`, or with an empty `predicate`, is unconditional. This does not change.
- Every predicate that was valid before this change opens in the workbench: in Visual mode when rule 5 allows it, otherwise in Formula mode.
- The workbench never rewrites a predicate that the user did not edit in Visual mode.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @condition-workbench
Feature: Condition Workbench
  As a rule creator
  I want to build a condition with plain-language rows or a formula and see its result on this tab
  So that I can make an action show only where I need it, without guessing

  Background:
    Given the side panel is open
    And the active tab is "http://state.labeler.test/?local.env=prod&local.role=viewer"
    And a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the localStorage keys "env", "role" and "debug" into "ENV", "ROLE" and "DEBUG"
    And the Tab Context is ready

  Scenario: A new action is unconditional
    When I add a banner action
    Then "btn-condition-always" must be checked
    And "condition-result" must have data-state "always"

  Scenario: A visual row writes the canonical formula
    Given I edit a banner action
    When I click "btn-condition-only-when"
    And I choose "$ROLE" in "select-condition-variable-0"
    And I choose "is not" in "select-condition-test-0"
    And I type "admin" in "input-condition-value-0"
    And I click "tab-condition-formula"
    Then "input-action-predicate" must have the value "$ROLE != 'admin'"
    And "condition-result" must have data-state "shows"

  Scenario: The result names the deciding clause
    Given I edit a banner action with the predicate "$ENV == 'prod' and $ROLE == 'admin'"
    Then "condition-result" must have data-state "hidden"
    And "condition-result" must contain "False: $ROLE == 'admin' ($ROLE is \"viewer\")"

  Scenario: A missing value is shown as missing
    Given I edit a banner action with the predicate "$DEBUG"
    Then "condition-result" must have data-state "hidden"
    And "condition-result" must contain "$DEBUG is missing"

  Scenario: An "or" of equal tests inside "and" is one "is one of" row
    Given I edit a banner action with the predicate "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'"
    Then the workbench must show the "Visual" tab
    And "select-condition-join" must have the value "and"
    And "select-condition-test-0" must have the value "is one of"
    And "condition-value-item-0-0" must contain "prod"
    And "condition-value-item-0-1" must contain "staging"
    And "select-condition-test-1" must have the value "is not"

  Scenario: A complex predicate opens in Formula mode
    Given I edit a banner action with the predicate "$ENV == 'prod' and $ROLE == 'admin' or $DEBUG"
    Then the workbench must show the "Formula" tab
    And "tab-condition-visual" must be disabled
    And "notice-condition-visual-unavailable" must be visible

  Scenario: A change of tab without an edit keeps the text
    Given I edit a banner action with the predicate "( $ENV==\"prod\" )"
    When I click "tab-condition-visual"
    And I click "tab-condition-formula"
    Then "input-action-predicate" must have the value "( $ENV==\"prod\" )"

  Scenario: "only one of these" is available only for two rows
    Given I edit a banner action with two visual rows
    Then "select-condition-join" must offer "only one of these is true"
    When I click "btn-add-condition"
    Then "select-condition-join" must not offer "only one of these is true"

  Scenario: A syntax error marks the token, not a character number
    Given I edit a banner action
    When I click "btn-condition-only-when"
    And I click "tab-condition-formula"
    And I type "$ENV = 'prod'" in "input-action-predicate"
    Then "predicate-highlight" must mark the text "="
    And "error-action-predicate" must contain "Use == to compare"
    And "error-action-predicate" must not contain "character"
    And "condition-result" must have data-state "invalid"

  Scenario: An undeclared variable blocks the save
    Given I edit a banner action
    When I type "$EVN == 'prod'" in the formula
    And I click "btn-save-config"
    Then the configuration must not be saved
    And "error-action-predicate" must contain "$EVN"

  Scenario: An empty row value blocks the save
    Given I edit a banner action
    When I click "btn-condition-only-when"
    And I click "btn-save-config"
    Then the configuration must not be saved
    And "error-condition-row-0" must contain "Type a value"

  Scenario: A suggestion adds a row for the current value
    Given I edit a banner action
    When I click "btn-condition-only-when"
    And I click "condition-suggestion-ENV"
    Then "select-condition-variable-0" must have the value "ENV"
    And "select-condition-test-0" must have the value "is"
    And "input-condition-value-0" must have the value "prod"

  Scenario: A variable button inserts at the caret
    Given I edit a banner action in Formula mode with the predicate "not "
    When I click "btn-insert-variable-DEBUG"
    Then "input-action-predicate" must have the value "not $DEBUG"
    And "input-action-predicate" must have focus

  Scenario: Test values change only the result line
    Given I edit a banner action with the predicate "$ROLE == 'admin'"
    When I open "section-test-values"
    And I choose "Text" in "select-test-value-state-ROLE"
    And I type "admin" in "input-test-value-ROLE"
    Then "condition-result" must have data-state "shows"
    And "condition-result" must contain "With test values:"
    When I close the action editor and open it again
    Then "select-test-value-state-ROLE" must have the value "From tab"

  Scenario: Test values can be missing or empty
    Given I edit a banner action with the predicate "defined $ROLE"
    When I choose "Missing" in "select-test-value-state-ROLE"
    Then "condition-result" must have data-state "hidden"
    When I choose "Empty" in "select-test-value-state-ROLE"
    Then "condition-result" must have data-state "shows"

  Scenario: No tab values without a match
    Given the draft trigger is changed to "other.labeler.test"
    When I edit a banner action with the predicate "$ROLE == 'admin'"
    Then "condition-result" must have data-state "unknown"
    And "condition-result" must contain "This configuration does not match this tab."

  Scenario: Always omits the predicate on save
    Given I edit a banner action with the predicate "$ROLE == 'admin'"
    When I click "btn-condition-always"
    And I save the configuration
    Then the stored action must have no "predicate" key

  Scenario: Always keeps the condition until the editor closes
    Given I edit a banner action with the predicate "$ROLE == 'admin'"
    When I click "btn-condition-always"
    And I click "btn-condition-only-when"
    Then the condition must be "$ROLE == 'admin'"

  Scenario: An imported predicate that is not edited is saved unchanged
    Given a stored action with the predicate "( $ENV==\"prod\" )"
    When I open the action editor
    And I change the banner text
    And I save the configuration
    Then the stored predicate must be "( $ENV==\"prod\" )"
```

---

## 4. Differences from the Wireframe

The wireframe `option-d-unified-workbench.html` shows the direction. This spec changes these points:

| Wireframe | Spec | Reason |
|---|---|---|
| Fixed templates (`Production Only`, `Admin Role`) that use `$ENV` and `$ROLE` | Suggestions from the declared variables and their tab values (rule 7) | A fixed template can name a variable that the configuration does not declare. That makes an undeclared-variable error. |
| A `NOT` button on each row | Named negative tests: `is not`, `does not contain`, `is not one of`, `is missing` (rule 6) | Plain words are easier to read than `not ($V == 'x')`. The meaning with missing values stays exact. |
| `EXACTLY ONE matches (XOR)` for any number of rows | `only one of these is true` only for 2 rows (rule 4) | `a xor b xor c` is true when 1 or 3 parts are true. It is not "exactly one". |
| `defined` test labeled "defined" | `is present`, next to `has a value`, `is empty` and `is missing` | The four labels show the difference between set, empty and missing values. |
| Test values typed as text only | A state per variable: `From tab`, `Text`, `Empty`, `Missing` (rule 10) | Text cannot make a missing value. Missing and empty give different results. |
| A separate simulator pane and overlay preview to the right of the panel | Test values in a closed section under the result line | The side panel is about 360 px wide and has no room for a second column. |
| Evaluation in the page with string replacement | The engine parser and evaluator (rule 9) | The editor and the page must never give different results. |
| A rest card preview inside the editor | The action card in the action list shows the status (`specs/06-user-interface/multiple-actions/spec.md`) | The list already shows the card. Two copies would be redundant. |
