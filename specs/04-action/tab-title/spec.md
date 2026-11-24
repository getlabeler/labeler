# Specification: 04.4 - Tab Title Renaming

## 1. Functional Requirements
1. **Title Modification**: Customizes the tab title displayed in the browser tab bar using one of three modes:
   - `prefix`: Prepends a string to the existing page title (e.g., `[PROD] Dashboard`).
   - `suffix`: Appends a string to the existing page title (e.g., `Dashboard - [DEV]`).
   - `replace`: Completely replaces the title with a custom string.
2. **SPA Mutation Protection**: Listens for client-side DOM title mutations (`<title>` or `document.title`) and re-applies the configured prefix or suffix so client-side SPA routing cannot overwrite the label.
3. **Reversion on Teardown**: When a rule deactivates or the tab navigates to a non-matching site, the original title must be restored cleanly.
4. **Tab Color (optional)**: When a tab action has a `color`, the tab is also colored:
   - The page's favicons (`link[rel*="icon"]`) are removed and one colored circle favicon is inserted. It carries `data-labeler-colored-favicon="true"`, `data-testid="tab-favicon"` and `data-tab-color="<color>"`.
   - The `<meta name="theme-color">` content is set to the color. If the page has no such tag, Labeler adds one.
   - When several active tab actions have a color, the last one wins.
5. **Color Reversion on Teardown**: The colored favicon is removed and the page's own favicons are put back. The page's own theme color is restored. A theme-color tag that Labeler added is removed.

---

## 2. Configuration Schema (JSON)

Tab title modifications are declared as items within the configuration's `actions` array:

```json
{
  "type": "tab_title",
  "mode": "prefix",
  "text": "[PROD] "
}
```

### JSON Compatibility Contract
- `type` must equal `"tab_title"` (with `"tabTitle"` supported for backwards compatibility).
- `mode` is required and must be `"prefix"`, `"suffix"`, or `"replace"`.
- `text` is required and supports variable interpolation (e.g., `"[PROD - $REGION] "`).
- `color` is optional (any CSS color). Without it, the favicon and the theme color do not change.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @tab-title
Feature: Tab Title Renaming
  As a user with dozens of open tabs
  I want tab titles prefixed with their environment
  So that I can identify tabs directly from the browser tab bar without switching to them

  Scenario: Prepend prefix to tab title
    Given the page has initial document title "Customer Portal"
    And a tab title action configured with prefix "[UAT] "
    When the tab title action is applied
    Then the document title must become "[UAT] Customer Portal"

  Scenario: Maintain prefix when SPA changes the page title
    Given the tab title was prefixed as "[PROD] Dashboard"
    When the client-side router changes the title to "Analytics Overview"
    Then the system must update the document title to "[PROD] Analytics Overview"

  Scenario: Revert tab title on teardown
    Given an active tab title action with prefix "[STAGING] " on document "Accounts"
    When the active rule deactivates
    Then the document title must revert back to "Accounts"

  Scenario: Color the tab favicon and theme color
    Given the page has its own favicon and a theme-color meta tag with content "#123456"
    And a tab title action with color "#ef4444"
    When the tab title action is applied
    Then the favicon with data-testid "tab-favicon" must have data-tab-color "#ef4444"
    And the page's own favicon must be removed
    And the theme-color meta tag content must be "#ef4444"

  Scenario: Restore the favicon and theme color on teardown
    Given the tab was colored "#ef4444" on a page with its own favicon and theme color "#123456"
    When the active rule deactivates
    Then the favicon with data-testid "tab-favicon" must be removed
    And the page's own favicon must be restored
    And the theme-color meta tag content must be "#123456"
```
