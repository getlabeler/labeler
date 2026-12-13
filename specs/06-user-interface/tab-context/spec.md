# Specification: 06.4 - Tab Context (Live Variable Values for the Editor)

The **Tab Context** gives the side panel the values that the variables of a configuration have on the page in the active tab. The Condition Workbench (`specs/06-user-interface/condition-workbench/spec.md`) and the action cards (`specs/06-user-interface/multiple-actions/spec.md`) use it to show if an action shows on this tab. Terms follow `glossary.md` §1.

The side panel can read the URL of the active tab, but only the page can read its cookies and web storage. So the content script of the active tab computes the values and sends them to the side panel.

## 1. Functional Requirements

1. **Request**:
   - The side panel sends a request to the content script of the active tab in the window that hosts the side panel.
   - The request holds the **draft configuration** from the open form: its `triggers`, `extractions` and `transformations`, with unsaved changes. It does not hold a stored configuration ID, because the draft can be different from the stored copy.
   - Each request has a request number. The side panel uses only the response to its latest request and ignores older responses.

2. **Match gate (privacy)**:
   - The content script first evaluates the draft triggers against the page URL with the trigger contract (`specs/01-trigger/`).
   - When no trigger matches, the response state is `no-match`. The content script reads no cookie and no storage key for this request.
   - The draft `enabled` flag has no effect on the match gate. A user who edits a disabled configuration can still see its values on a matching page.
   - The match gate does not use evaluation order. A draft that would be shadowed on this page still gets its values.

3. **Values**:
   - When a trigger matches, the content script runs the draft extractions and transformations with the same code as a page evaluation (`specs/02-extract/`, `specs/03-transform/`). For the same configuration and the same page state, the values must be equal to the values the page indicators use.
   - It reads only the cookie and storage keys that the draft references, with the key-scoped readers of `specs/02-extract/spec.md`. It never lists keys and never copies all cookies.
   - The response lists each declared variable (the `targetVariable` of each extraction and transformation step, without duplicates, in declaration order) with:
     - `name`: the variable name without `$`.
     - `state`: `value` (a non-empty string), `empty` (`""`) or `missing` (`undefined`).
     - `value`: the string, only for the state `value`.
     - `reason`: for the state `missing`, a short reason in plain words, for example `No localStorage key "debug".`, `The URL has no query parameter "tenant".` or `Step t2 (base64-decode) cleared the value.`
   - A missing value stays missing. It is never sent or shown as `""`.
   - The response also lists each transformation step (`steps`, in evaluation order) with the value that the step receives as its input:
     - `id`: the step `id`.
     - `input`: `value`, `empty` or `missing`, with the same meaning as `state` above.
     - `value`: the input string, only for the input `value`.
   - The step input is the value of the source variable after the extractions and all earlier steps, before the step runs. It can be different from the final value of the variable, because a later step, or the step itself when it has no `targetVariable`, can change the variable.

4. **Response states** (the side panel adds `loading` while it waits):

   | State | When | What the editor shows |
   |---|---|---|
   | `loading` | A request is open | `Reading this tab…` |
   | `ready` | A trigger matches and the values are computed | The values |
   | `no-match` | No draft trigger matches the page URL | `This configuration does not match this tab.` |
   | `unavailable` | The tab has no content script (a `chrome://` page, the new tab page, a store page, a page that is still loading, no host access in Firefox), or no response comes in 1000 ms | `Labeler cannot read this tab.` and the reason |

5. **Refresh**:
   - The side panel sends a new request when:
     - An editor that uses the Tab Context opens.
     - The active tab changes.
     - The URL of the active tab changes, including client-side (SPA) navigation.
     - The draft triggers, extractions or transformations change. The request waits until 300 ms pass with no further change.
     - The user clicks the refresh button (`btn-refresh-tab-context`).
   - There is no timer. A cookie or storage value that the page changes later shows after the next refresh.
   - Changes to actions or predicates do not send a request. The side panel evaluates predicates with the values it already has.

6. **Privacy**:
   - The side panel keeps the values in memory only while the configuration form is open. It discards them when the form closes.
   - The values are never written to extension storage, never logged (also not to the console of the page or of the side panel) and never sent anywhere other than the side panel.
   - `PRIVACY.md` must state that the side panel shows these values while a configuration form is open. Update it in the same change that implements this spec.
   - A value goes into the configuration only when the user adds it with a click (rule 11) and then saves the configuration. After that it is configuration data: it is stored, exported and shared like any other field. `PRIVACY.md` must state this.

7. **Fail gracefully**:
   - An error in the content script while it computes the values gives the state `unavailable` with the reason `Labeler could not read the values on this page.`. The error never reaches the page and never breaks the site.
   - A bad regex or a failed step gives the same result as on the page: the value of that step is `missing`, with its reason.

8. **Scope**:
   - The transformation debugger (`specs/03-transform/spec.md` rule 7) keeps its URL-only preview in this change. A later change can move it to the Tab Context.

9. **UI Testability Identifiers (Stable Contract)**:
   - Tab Context status line: `data-testid="tab-context-status"`, with `data-state` set to `loading`, `ready`, `no-match` or `unavailable`.
   - Refresh button: `data-testid="btn-refresh-tab-context"`.
   - Add the current value to a lookup (rule 11): `data-testid="btn-add-current-to-lookup-<id>"`, where `<id>` is the step `id`, with `data-state` set to `add` or `exists`.

10. **Action previews**:
    - When the state is `ready`, the previews in the action editor (`preview-banner`, `preview-diagonal-banner`, `preview-corner-badge`, `preview-tab-title`) show the text with the Tab Context values filled in, the same way the page does.
    - A token `{{$NAME}}` is filled in when `NAME` is a declared variable with the state `value` or `empty`. Spaces inside the braces are allowed (`{{ $NAME }}`).
    - A token for a `missing` variable, and any undeclared token, stays as typed in the preview. The preview does not read the page for it.
    - In every other state (`loading`, `no-match`, `unavailable`) the previews show the text as typed.
    - The preview only changes what is shown. The stored action text keeps its tokens.

11. **Add the current value to a lookup**:
    - Purpose: many sites show only a numeric account ID (for example the X `twid` cookie). The user can name such an ID only with a `lookup` map (`specs/03-transform/lookup-table/spec.md`). This rule lets the user put the ID of the current tab into the map with one click, so they do not have to find it in the developer tools.
    - **When it shows**: the parameter form of a `lookup` step shows the button `btn-add-current-to-lookup-<id>` only when all of these are true:
      - The latest response has the state `ready`.
      - That response still applies to this step: it was read from the tab URL that is active now, and the draft triggers, the draft extractions, every earlier step and the source of this step are the same as in its request. The step's own parameters (its map, default and case setting) do not change its input, so editing them does not hide the button.
      - The step `id` occurs only once in the request and once in the draft, and the response has an entry for it in `steps` with the input `value` (a non-empty string).
      - The form is editable (not read-only and not disabled).
    - In all other cases the button is not in the DOM. This includes the states `no-match` and `unavailable`, a step input that is `empty` or `missing`, and a response for an older draft or another tab: a value is never offered for a step that it does not belong to, also not during the 300 ms wait before a refresh.
    - While a refresh is `loading`, the button stays when the latest response still applies to the step.
    - **What it shows**: the button shows the full input value. It never shortens the value. A long value wraps. Leading, trailing and repeated spaces stay visible. The value uses the monospace font.
    - **Two modes** (`data-state` on the button):
      - `add`: no row of the map matches the value. The text is `Add current value (<value>)`.
      - `exists`: a row matches the value. The text is `Go to current value (<value>)`.
    - **Row order**: the rows show the keys in map order. A JSON object puts keys that are array indexes (for example `"123"`) first, in ascending numeric order, so numeric keys can show in a different order than the user typed them.
    - **Match**: a row matches when its key matches the value with the key rules of the step: case-insensitive unless `caseSensitive` is `true` (`specs/03-transform/lookup-table/spec.md` rule 2). The key and the value are compared as they are, without trimming. When more than one row matches, the first row in map order is used, because that is the row that the lookup uses.
    - **Click in the mode `add`**: the editor adds a row at the end of the map, with the value as its key and an empty value. Then it moves the focus to the value input of the new row (`input-lookup-value-<id>-<n>`), so the user can type the label at once. The button then changes to the mode `exists`.
    - **Click in the mode `exists`**: the editor adds no row. It scrolls the first matching row into view and moves the focus to its value input.
    - **No silent writes**: the click changes only the draft. Nothing is written to extension storage until the user saves the configuration. Cancel discards the new row, the same as any other unsaved edit.
    - **Refresh**: the new row changes the draft transformations, so a new request is sent after 300 ms (rule 5). The input of a lookup step does not depend on its own map, so the step input stays the same and the button stays while the refresh loads.
    - **Accessible name**: the value input of a row with a key is named `Value for key <key>`, so a screen reader says which key the focused label belongs to.

---

## 2. Configuration Schema (JSON)

The Tab Context adds no configuration fields and no storage keys. It reads the same fields that a page evaluation reads.

The message contract, for reference (field names are normative, transport details are not):

```json
{
  "type": "labeler/tab-context-request",
  "requestId": 42,
  "draft": {
    "triggers": [{ "type": "host", "pattern": "*.prod.acme.internal" }],
    "extractions": [
      { "type": "subdomain", "index": 1, "targetVariable": "ROLE_HOST" },
      { "type": "local-storage", "key": "debug", "targetVariable": "DEBUG" }
    ],
    "transformations": [
      { "id": "t1", "operation": "to-upper", "sourceVariable": "ROLE_HOST", "targetVariable": "ROLE" },
      { "id": "t2", "operation": "lookup", "sourceVariable": "ROLE", "map": { "ADMIN": "Administrator" } }
    ]
  }
}
```

```json
{
  "type": "labeler/tab-context-response",
  "requestId": 42,
  "state": "ready",
  "url": "https://admin.prod.acme.internal/users",
  "variables": [
    { "name": "ROLE_HOST", "state": "value", "value": "admin" },
    { "name": "DEBUG", "state": "missing", "reason": "No localStorage key \"debug\"." },
    { "name": "ROLE", "state": "value", "value": "Administrator" }
  ],
  "steps": [
    { "id": "t1", "input": "value", "value": "admin" },
    { "id": "t2", "input": "value", "value": "ADMIN" }
  ]
}
```

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @tab-context
Feature: Tab Context
  As a rule creator
  I want the editor to know the variable values of the page in the active tab
  So that I can see if an action shows on this page before I save

  Background:
    Given the side panel is open
    And the active tab is "http://state.labeler.test/?local.tenant=acme"

  Scenario: Storage values come from the page
    Given a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the localStorage key "tenant" into "TENANT"
    When the Tab Context is ready
    Then "tab-context-status" must have data-state "ready"
    And the variable "TENANT" must have the state "value" and the value "acme"

  Scenario: Unsaved extractions are used
    Given a configuration form whose draft has the trigger "state.labeler.test"
    When I add an extraction of the localStorage key "tenant" into "TENANT" without saving
    And 300 ms pass
    Then the variable "TENANT" must have the value "acme"

  Scenario: A missing storage key is missing, not empty
    Given a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the localStorage key "debug" into "DEBUG"
    When the Tab Context is ready
    Then the variable "DEBUG" must have the state "missing"
    And its reason must be 'No localStorage key "debug".'

  Scenario: No storage key is read when no trigger matches
    Given a configuration form whose draft has the trigger "other.labeler.test"
    And the draft extracts the localStorage key "tenant" into "TENANT"
    When the Tab Context request completes
    Then "tab-context-status" must have data-state "no-match"
    And the response must hold no variable values

  Scenario: A browser page cannot be read
    Given the active tab is "chrome://extensions"
    And a configuration form is open
    When the Tab Context request completes
    Then "tab-context-status" must have data-state "unavailable"

  Scenario: A page change shows after a refresh
    Given a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the localStorage key "tenant" into "TENANT"
    And the Tab Context is ready
    When the page sets the localStorage key "tenant" to "globex"
    And I click "btn-refresh-tab-context"
    Then the variable "TENANT" must have the value "globex"

  Scenario: Only the latest response is used
    Given a configuration form whose draft has the trigger "state.labeler.test"
    When the side panel sends two requests and the first response comes in last
    Then the editor must show the values of the second response

  Scenario: Values are not kept after the form closes
    Given a configuration form with a ready Tab Context
    When I cancel the form
    Then extension storage must hold no extracted value

  Scenario: The banner preview shows the value from the tab
    Given a configuration form whose draft extracts the query parameter "role" into "ROLE"
    And the active tab is "http://state.labeler.test/?role=admin"
    And the Tab Context is ready
    When I edit a banner action with the text "Signed in as {{$ROLE}}"
    Then "preview-banner" must show "Signed in as admin"
    And the stored action text must stay "Signed in as {{$ROLE}}"

  Scenario: The preview keeps a token it cannot fill
    Given the Tab Context is ready and the variable "DEBUG" is missing
    When I edit a banner action with the text "Debug {{$DEBUG}} on {{hostname}}"
    Then "preview-banner" must show "Debug {{$DEBUG}} on {{hostname}}"

  Scenario: A step reports its own input, not the final value
    Given a configuration form whose draft extracts the query parameter "role" into "ROLE"
    And the draft has a lookup step "t1" on "ROLE" without a target and the map "admin" = "Administrator"
    And the active tab is "http://state.labeler.test/?role=admin"
    When the Tab Context is ready
    Then the variable "ROLE" must have the value "Administrator"
    And the step "t1" must have the input "value" with the value "admin"
```

```gherkin
@ui @tab-context @lookup
Feature: Add the current value to a lookup
  As a rule creator
  I want to put the ID of the current tab into a lookup map with one click
  So that I do not have to find my own account ID in the developer tools

  Background:
    Given the side panel is open
    And the active tab is "http://state.labeler.test/?cookie.twid=u%3D123"
    And a configuration form whose draft has the trigger "state.labeler.test"
    And the draft extracts the cookie "twid" with the capture pattern "^u=(\d+)$" into "X_ID"
    And the draft has a lookup step "handle" from "X_ID" to "HANDLE" with an empty map

  Scenario: The button shows the full current value
    When the Tab Context is ready
    Then "btn-add-current-to-lookup-handle" must have data-state "add"
    And it must show "Add current value (123)"

  Scenario: A click adds a row and focuses its value input
    Given the Tab Context is ready
    When I click "btn-add-current-to-lookup-handle"
    Then "input-lookup-key-handle-0" must have the value "123"
    And "input-lookup-value-handle-0" must have the focus
    And "btn-add-current-to-lookup-handle" must have data-state "exists"
    And extension storage must not hold the key "123"

  Scenario: The saved label shows on the page
    Given the draft has a banner action with the text "Posting as {{$HANDLE}}"
    And the Tab Context is ready
    When I click "btn-add-current-to-lookup-handle"
    And I type "@BrandAccount"
    And I save the configuration
    Then the page banner must show "Posting as @BrandAccount"

  Scenario: A value that is already in the map focuses its row
    Given the lookup step "handle" has the map "100" = "@other" and "123" = "@BrandAccount"
    And the Tab Context is ready
    When I click "btn-add-current-to-lookup-handle"
    Then the map must still have 2 rows
    And "input-lookup-value-handle-1" must have the focus

  Scenario: A key in a different case matches when keys are case-insensitive
    Given the active tab is "http://state.labeler.test/?local.env=Prod"
    And the draft extracts the localStorage key "env" into "ENV"
    And the draft has a lookup step "env" from "ENV" to "ENV_NAME" with the map "prod" = "Production"
    When the Tab Context is ready
    Then "btn-add-current-to-lookup-env" must have data-state "exists"

  Scenario: Cancel discards the added row
    Given the Tab Context is ready
    When I click "btn-add-current-to-lookup-handle"
    And I cancel the form
    Then the stored configuration must have an empty lookup map

  Scenario Outline: No button without a current value
    Given <condition>
    When the Tab Context request completes
    Then "btn-add-current-to-lookup-handle" must not exist

    Examples:
      | condition                                                    |
      | the page has no cookie "twid"                                |
      | the draft trigger is "other.labeler.test"                    |
      | the active tab is "chrome://extensions"                      |
      | the cookie "twid" is "u=" so the capture gives no value      |
```
