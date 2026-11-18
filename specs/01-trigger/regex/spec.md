# Specification: 01.2 - Regex URL Matching

## 1. Functional Requirements
1. **Full URL Evaluation**: Regular expressions are evaluated against the full URL string (`window.location.href`).
2. **ReDoS Protection**: The configuration validator must reject syntactically malformed patterns or patterns that exhibit catastrophic backtracking before writing to storage.
3. **Capture Persistence**: Any matched capture groups must be stored in the execution state for downstream consumption by extractors and mappers.

---

## 2. Configuration Schema (JSON)

```json
{
  "trigger": {
    "type": "regex",
    "pattern": "^https:\\/\\/[a-z0-9-]+\\.mycorp\\.com\\/app\\/v[0-9]+\\/.*[?&]env=dev",
    "caseSensitive": false
  }
}
```

### JSON Compatibility Contract
- When `type` is `"regex"`, `pattern` must be a valid regular expression string.
- Backslashes in regex must be properly escaped in JSON (e.g. `\\/`, `\\.`).
- `caseSensitive` is optional and defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @regex
Feature: Regex URL Matching
  As an advanced user
  I want to match pages using regular expressions
  So that I can target complex path structures and query parameters

  Scenario: Match full URL with path and query parameters
    Given a regex trigger with pattern "^https:\/\/[a-z0-9-]+\.mycorp\.com\/app\/v[0-9]+\/.*[?&]env=dev"
    When the active tab URL is "https://secure.mycorp.com/app/v2/dashboard?user=12&env=dev"
    Then the trigger evaluation should be true

  Scenario: Regex fails on mismatched path
    Given a regex trigger with pattern "^https:\/\/internal\.dev\.net\/admin\/.*"
    When the active tab URL is "https://internal.dev.net/public/docs"
    Then the trigger evaluation should be false

  Scenario: Prevent ReDoS on catastrophic backtracking input
    Given an invalid or dangerous regex pattern "(x+x+)+y"
    When the engine validates the regex during rule creation
    Then the system should reject the pattern with a validation error
```
