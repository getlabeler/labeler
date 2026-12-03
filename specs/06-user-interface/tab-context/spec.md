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
   - The draft `isActive` flag has no effect on the match gate. A user who edits a disabled configuration can still see its values on a matching page.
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

7. **Fail gracefully**:
   - An error in the content script while it computes the values gives the state `unavailable` with the reason `Labeler could not read the values on this page.`. The error never reaches the page and never breaks the site.
   - A bad regex or a failed step gives the same result as on the page: the value of that step is `missing`, with its reason.

8. **Scope**:
   - The transformation debugger (`specs/03-transform/spec.md` rule 7) keeps its URL-only preview in this change. A later change can move it to the Tab Context.

9. **UI Testability Identifiers (Stable Contract)**:
   - Tab Context status line: `data-testid="tab-context-status"`, with `data-state` set to `loading`, `ready`, `no-match` or `unavailable`.
   - Refresh button: `data-testid="btn-refresh-tab-context"`.

10. **Action previews**:
    - When the state is `ready`, the previews in the action editor (`preview-banner`, `preview-diagonal-banner`, `preview-corner-badge`, `preview-tab-title`) show the text with the Tab Context values filled in, the same way the page does.
    - A token `{{$NAME}}` or `{{NAME}}` is filled in when `NAME` is a declared variable with the state `value` or `empty`. Spaces inside the braces are allowed (`{{ $NAME }}`).
    - A token for a `missing` variable, and any other token (for example a query parameter or `{{hostname}}`), stays as typed. The preview does not read the page for it.
    - In every other state (`loading`, `no-match`, `unavailable`) the previews show the text as typed.
    - The preview only changes what is shown. The stored action text keeps its tokens.

---

## 2. Configuration Schema (JSON)

The Tab Context adds no configuration fields and no storage keys. It reads the same fields that a page evaluation reads.

The message contract, for reference (field names are normative, transport details are not):

```json
{
  "type": "labeler/tab-context-request",
  "requestId": 42,
  "draft": {
    "triggers": [{ "type": "domain", "pattern": "*.prod.acme.internal", "matchType": "subdomain" }],
    "extractions": [
      { "type": "domain", "sourceVariable": "SUBDOMAIN_1", "targetVariable": "ROLE_HOST" },
      { "type": "localStorage", "key": "debug", "targetVariable": "DEBUG" }
    ],
    "transformations": [
      { "id": "t1", "operation": "to-upper", "sourceVariable": "ROLE_HOST", "targetVariable": "ROLE" }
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
    { "name": "ROLE", "state": "value", "value": "ADMIN" }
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
```
