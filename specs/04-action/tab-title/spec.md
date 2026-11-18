# Specification: 04.4 - Tab Title Renaming

## 1. Functional Requirements
1. **Title Modification**: Customizes the tab title displayed in the browser tab bar using one of three modes:
   - `prefix`: Prepends a string to the existing page title (e.g., `[PROD] Dashboard`).
   - `suffix`: Appends a string to the existing page title (e.g., `Dashboard - [DEV]`).
   - `replace`: Completely replaces the title with a custom string.
2. **SPA Mutation Protection**: Listens for client-side DOM title updates and re-applies the configured prefix or suffix so client-side SPA routing cannot erase the label.
3. **Reversion on Teardown**: When a rule deactivates, the original title must be restored.

---

## 2. Configuration Schema (JSON)

```json
{
  "tabTitle": {
    "mode": "prefix",
    "text": "[PROD] "
  }
}
```

### JSON Compatibility Contract
- `mode` is required and must be `"prefix"`, `"suffix"`, or `"replace"`.
- `text` is required and supports variable interpolation (e.g., `"[PROD - $REGION] "`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @tab-title
Feature: Tab Title Renaming
  As a user with dozens of open tabs
  I want tab titles prefixed with their environment
  So that I can identify tabs directly from the browser tab bar without switching to them

  Scenario: Prepend prefix to tab title
    Given the page has initial document title "Customer Portal"
    And a tab title indicator configured with prefix "[UAT] "
    When the tab title indicator is applied
    Then the document title must become "[UAT] Customer Portal"

  Scenario: Maintain prefix when SPA changes the page title
    Given the tab title was prefixed as "[PROD] Dashboard"
    When the client-side router changes the title to "Analytics Overview"
    Then the system must update the document title to "[PROD] Analytics Overview"

  Scenario: Revert tab title on teardown
    Given an initial title "Settings" was modified to "[DEV] Settings"
    When the user navigates away and the rule deactivates
    Then the document title must revert back to "Settings"
```
