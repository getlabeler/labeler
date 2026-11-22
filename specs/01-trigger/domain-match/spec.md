# Specification: 01.1 - Domain Matching

## 1. Functional Requirements
1. **Hostname Matching**: Evaluates the page hostname against a configured target domain string.
2. **Normalization**:
   - Hostnames must be lowercased before comparison (unless `caseSensitive: true`).
   - Standard URL protocols (`http://`, `https://`) and path slashes must be stripped automatically if entered by the user.
   - Port numbers (e.g. `:3000`) must be ignored unless explicitly included in the pattern.

---

## 2. Configuration Schema (JSON)

Domain triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "domain",
      "pattern": "console.cloud.example.com",
      "matchType": "exact",
      "caseSensitive": false
    }
  ]
}
```

### JSON Compatibility Contract
- `pattern` must be a non-empty string representing a hostname.
- `matchType` defaults to `"exact"` if omitted.
- Missing `caseSensitive` defaults to `false`.
- Legacy configurations declaring `"trigger": { ... }` (singular) must be accepted and normalized to `"triggers": [ ... ]`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @domain
Feature: Exact Domain Matching
  As a user
  I want rules to match exact hostnames
  So that labels are scoped specifically to targeted web services

  Scenario: Exact hostname match without protocol or path
    Given a trigger with exact domain pattern "console.cloud.example.com"
    When the active tab URL is "https://console.cloud.example.com/projects"
    Then the trigger evaluation should be true

  Scenario: Hostname mismatch
    Given a trigger with exact domain pattern "console.cloud.example.com"
    When the active tab URL is "https://billing.cloud.example.com/projects"
    Then the trigger evaluation should be false

  Scenario: Case-insensitive hostname matching
    Given a trigger with exact domain pattern "portal.dev.net"
    When the active tab URL is "https://PORTAL.DEV.NET/index.html"
    Then the trigger evaluation should be true
```
