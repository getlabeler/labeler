# Specification: 02.4 - Live Values (cookies, web storage, meta elements and the page title)

## 1. Functional Requirements

1. **Purpose**: Sites often write cookies and web storage after the page loads, for example when an auth request returns. Single-page sites can also change meta elements in the head without a reload. The indicators must show the new value without a reload or a navigation.
2. **Watched Keys**: The watched keys are the `cookie`, `local-storage`, `session-storage`, and `meta` keys referenced in the `extractions` of the applied configuration (rule 6 in `specs/02-extract/spec.md`). When the applied configuration has a `title` extraction, the page's own title is a watched value too (`specs/02-extract/title/spec.md`). The watched keys are computed again after each evaluation (URL change, configuration change, live change).
3. **Checks**:
   - While the tab is visible (`document.visibilityState === "visible"`) and at least one cookie, storage or meta key is watched, the extension checks the watched keys every 1000 ms.
   - With no watched cookie, storage or meta key, no timer runs. The page title alone never starts the timer.
   - **Page title:** while the title is watched, a change of the page's own title, seen by the title observer of `specs/04-action/tab-title/spec.md` rule 2, runs one check at once, also while the tab is hidden. Labeler's own title writes never run a check. When the timer runs, each check also reads the title.
   - When the tab becomes hidden, the timer stops. When the tab becomes visible again, one check runs at once and the timer starts again.
   - A `storage` event (a change from another tab of the same origin) for a watched `local-storage` or `session-storage` key, or with `key === null` (a `clear()`) while at least one such key is watched, runs one check at once. A storage event never checks because of a watched cookie, meta key or the title.
   - A check reads each watched key with the same key-scoped reader as an evaluation. It never lists keys, never builds a map of all cookies and never lists all meta elements. Meta elements are read again at each check; the extension does not observe DOM changes to find them.
4. **Change Detection**: A check compares each watched value with the value from the last evaluation. Only a difference, including a value that appears or disappears, runs a full evaluation.
5. **No Page Patching**: The extension never replaces or wraps page functions (for example `Storage.prototype.setItem` or the `document.cookie` setter) and adds no script to the page's main world.
6. **No Setting**: Live values have no on/off setting. They are always on.
7. **Display**:
   - A configuration that matches before its value exists shows the fallback value (or empty text) at once.
   - When an evaluation gives the same indicators and the same tab title as the current ones, nothing is drawn again and the title is not written again.
   - When a live change gives different indicators, they are drawn again, but pulse and flash do not start again. On a page load or a navigation, pulse and flash run as before.
8. **Fail Gracefully**: A read that throws during a check counts as `null`. A check never throws into the page.

---

## 2. Configuration Schema (JSON)

Live values add no configuration fields. Any `cookie`, `local-storage`, `session-storage`, `meta`, or `title` extraction is watched:

```json
{
  "extractions": [
    {
      "type": "local-storage",
      "key": "active_workspace",
      "defaultValue": "none",
      "targetVariable": "WS"
    }
  ]
}
```

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @live-values
Feature: Live Values
  As a rule creator
  I want indicators to follow cookie and storage values that the site writes after load
  So that the label is right as soon as the site knows the account or workspace

  Background:
    Given a matching configuration extracts local-storage key "active_workspace" into "WS" with defaultValue "none"
    And its banner text is "WS {{$WS}}"

  Scenario: Delayed write by the same tab
    Given the page has no localStorage key "active_workspace"
    And the banner shows "WS none"
    When the page script writes localStorage key "active_workspace" = "ws-prod-99" 1.5 s after load
    Then the banner should show "WS ws-prod-99" within 3 s
    And the page should not navigate or reload

  Scenario: Write from another tab of the same origin
    Given a second tab is open on the same origin
    When the second tab writes localStorage key "active_workspace" = "ws-dev-01"
    Then the banner in the first tab should show "WS ws-dev-01" within 3 s

  Scenario: Removed key
    Given the banner shows "WS ws-prod-99"
    When the page script removes localStorage key "active_workspace"
    Then the banner should show "WS none" within 3 s

  Scenario: No redraw when nothing changed
    Given the banner shows "WS ws-prod-99"
    When 3 s pass with no change to a watched key
    Then the banner element should not be drawn again

  Scenario: A change to an unwatched key does nothing
    Given no configuration references cookie "account_type"
    When the page writes cookie "account_type"
    Then the banner element should not be drawn again

  Scenario: No pulse or flash replay on a live change
    Given the configuration also has a page-border with pulse and flash
    And the flash from the page load has ended
    When the page writes a new value to localStorage key "active_workspace"
    Then the banner text should update
    And the page border should not flash again
    And the pulse animation should not start again

  Scenario: Checks pause while the tab is hidden
    Given the tab is hidden
    Then no watched key should be read
    When the tab becomes visible
    Then one check should run at once
    And the checks should continue every 1 s

  Scenario: No timer without watched keys
    Given the applied configuration references no cookie, storage, or meta key
    Then no check timer should run
```
