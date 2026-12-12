# Specification: 04.4 - Browser Tab (`browser-tab`)

## 1. Functional Requirements
1. **Title Modification**: Customizes the tab title displayed in the browser tab bar using one of three modes (default `"prefix"`):
   - `prefix` (default): Prepends a string to the existing page title (e.g., `[PROD] Dashboard`).
   - `suffix`: Appends a string to the existing page title (e.g., `Dashboard - [DEV]`).
   - `replace`: Completely replaces the title with a custom string.
2. **SPA Mutation Protection**: Listens for client-side DOM title mutations (`<title>` or `document.title`) and re-applies the configured prefix, suffix, or replacement so client-side SPA routing cannot overwrite the label.
   - Labeler recognizes its own title by its text, not by a time window. Every page title change is labeled, also when the page sets the title twice in a row (for example `Loading...` and then the real title).
   - Titles are compared in the form `document.title` returns: ASCII whitespace (tab, line feed, form feed, carriage return, space) removed at the ends and collapsed inside. Other spaces, such as `&nbsp;` (U+00A0) and U+3000, are part of the title. Labeler never takes its own title for the page's title, so the label never stacks (`[PROD] [PROD] …`), also when the action text has repeated whitespace.
   - **Loop guard:** Labeler re-applies the label at most 10 times in any 1 second (a sliding window). When the page changes the title again after that, Labeler stops re-applying the label and logs one warning. The next evaluation that applies the tab actions applies the label again and starts a new count: a navigation, a configuration change, or a live value change that changes the tab actions. A live value change that keeps the same tab actions does not write the title (`specs/02-extract/live-values/spec.md`). Labeler never competes with the page for the title in an endless loop.
3. **Reversion on Teardown**: When a configuration deactivates or the tab navigates to a non-matching site, the original title must be restored cleanly.
4. **Tab Color (optional)**: When a `browser-tab` action has a `color`, the tab is also colored:
   - The page's favicons (`link[rel*="icon"]`) are removed and one colored circle favicon is inserted. It carries `data-labeler-colored-favicon="true"`, `data-testid="tab-favicon"` and `data-tab-color="<color>"`.
   - The `<meta name="theme-color">` content is set to the color. If the page has no such tag, Labeler adds one.
   - When several active `browser-tab` actions have a color, the last one wins.
5. **Color Reversion on Teardown**: The colored favicon is removed and the page's own favicons are put back. The page's own theme color is restored. A theme-color tag that Labeler added is removed.
6. **Native Tab Groups (optional, `groupTab: true`)**: In browsers with the `tabGroups` API (Chrome, Edge), the background worker puts a matching tab into a native tab group titled with the tab action `text` and colored with the nearest tab group color.
   - **Group color mapping:** exact native color names (`grey`/`gray`, `blue`, `red`, `yellow`, `green`, `pink`, `purple`, `cyan`, `orange`) match directly. Any other valid CSS color (3/4/6/8-digit hex, `rgb()`/`rgba()`, `hsl()`/`hsla()`, or standard CSS named color) is parsed and matched to the nearest of the nine reference light-theme Chrome tab group colors using perceptual distance in OKLab (with lightness weighted at `0.25` relative to chromaticity so dark or bright shades keep their hue and achromatic greys stay `grey`):
     - `grey`: `#5F6368`
     - `blue`: `#1A73E8`
     - `red`: `#D93025`
     - `yellow`: `#F9AB00`
     - `green`: `#188038`
     - `pink`: `#D01884`
     - `purple`: `#9334E6`
     - `cyan`: `#007B83`
     - `orange`: `#E8710A`
   - **Fallback color:** when `color` is absent, empty, or cannot be parsed as a CSS color, the group color defaults to `cyan`.
   - **One group per label:** tabs in the same window whose winning tab action has the same group title and the same group color share one Labeler group. A second matching tab joins the existing group. It does not get a group of its own.
   - Tabs in different windows never share a group.
   - When a tab in a Labeler group gets a different label (for example, it navigates from production to staging), it moves to the group for its new label, or to a new group when there is none. The group it leaves keeps its title and color, so the other tabs in it are not relabelled.
   - When a tab stops matching, or its tab action turns off `groupTab`, it leaves its Labeler group.
   - **User groups are never touched:** a tab that is in a group the user made stays in that group, and Labeler never renames, recolors or joins that group.
   - Browsers without the `tabGroups` API (Firefox) skip grouping. The title modification still applies.

---

## 2. Configuration Schema (JSON)

Browser tab actions are declared as items within the configuration's `actions` array:

```json
{
  "type": "browser-tab",
  "mode": "prefix",
  "text": "[PROD - {{$REGION}}] ",
  "color": "#dc2626",
  "groupTab": true
}
```

### JSON Compatibility Contract
- `type` must be `"browser-tab"`.
- `text` is required (non-blank string `/\S/`) and supports `{{$VAR}}` interpolation (`specs/04-action/spec.md` rule 4).
- `mode` is optional: `"prefix"`, `"suffix"`, or `"replace"` (default `"prefix"`).
- `color` is optional (any CSS color). Without it, the favicon and theme color do not change, and `groupTab` falls back to `"cyan"`.
- `groupTab` is optional (boolean, default `false`).
- `id`, `enabled`, and `predicate` work the same as on every other action.
- Legacy `tab_title`, `tabTitle`, and `tab` action types are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @browser-tab
Feature: Browser Tab Title, Color, and Grouping
  As a user with dozens of open tabs
  I want tab titles, colors, and tab groups labeled with their environment
  So that I can identify tabs directly from the browser tab bar without switching to them

  Scenario: Prepend prefix to tab title (default mode)
    Given the page has initial document title "Customer Portal"
    And a browser-tab action configured with text "[UAT] " and no mode
    When the browser-tab action is applied
    Then the document title must become "[UAT] Customer Portal"

  Scenario: Maintain prefix when SPA changes the page title
    Given the tab title was prefixed as "[PROD] Dashboard"
    When the client-side router changes the title to "Analytics Overview"
    Then the system must update the document title to "[PROD] Analytics Overview"

  Scenario: Label the last title when the page sets the title twice in a row
    Given the tab title was prefixed as "[ADM] Cloud Portal"
    When the page sets the title to "Loading..."
    And the page sets the title to "Final" right after Labeler applies "[ADM] Loading..."
    Then the document title must become "[ADM] Final"

  Scenario: Stop re-applying when the page keeps resetting its title
    Given the tab title was prefixed as "[ADM] Mine"
    When the page resets the title to "Mine" every time it changes
    Then Labeler must re-apply the label at most 10 times in any 1 second
    And the page must stay responsive

  Scenario: Apply the label again after a loop guard pause
    Given Labeler stopped re-applying the label because the page kept resetting its title
    When the client-side router navigates to a new route with the title "Order #42"
    Then the document title must become "[ADM] Order #42"

  Scenario: Revert tab title on teardown
    Given an active browser-tab action with prefix "[STAGING] " on document "Accounts"
    When the configuration deactivates
    Then the document title must revert back to "Accounts"

  Scenario: Color the tab favicon and theme color
    Given the page has its own favicon and a theme-color meta tag with content "#123456"
    And a browser-tab action with color "#ef4444"
    When the browser-tab action is applied
    Then the favicon with data-testid "tab-favicon" must have data-tab-color "#ef4444"
    And the page's own favicon must be removed
    And the theme-color meta tag content must be "#ef4444"

  Scenario: Matching tabs share one Labeler tab group
    Given a configuration for "app.acme.corp" with a browser-tab action text "PROD", color "#ef4444" and groupTab true
    And two tabs in the same window that open "app.acme.corp"
    When both tabs are synced
    Then both tabs must be in the same tab group
    And that group must have the title "PROD" and the color "red"

  Scenario: Map an arbitrary hex color to the nearest native tab group color
    Given a configuration for "app.acme.corp" with a browser-tab action text "PROD", color "#D32F2F" and groupTab true
    When a tab opens "app.acme.corp" and is synced
    Then the tab must be in a tab group titled "PROD" with color "red"

  Scenario: A relabelled tab moves to the group for its new label
    Given two tabs share the Labeler group "PROD"
    And a configuration for "staging.acme.corp" with browser-tab action text "STAGING" and groupTab true
    When one tab navigates to "staging.acme.corp"
    Then that tab must be in a group titled "STAGING"
    And the other tab must stay in the group titled "PROD"

  Scenario: Restore the favicon and theme color on teardown
    Given the tab was colored "#ef4444" on a page with its own favicon and theme color "#123456"
    When the configuration deactivates
    Then the favicon with data-testid "tab-favicon" must be removed
    And the page's own favicon must be restored
    And the theme-color meta tag content must be "#123456"
```
