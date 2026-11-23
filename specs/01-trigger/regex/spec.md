# Specification: 01.2 - Regex URL Matching

## 1. Functional Requirements
1. **Full URL Evaluation**: Regular expressions are evaluated against the full URL string (`window.location.href`), pathname, or origin+pathname+search.
2. **ReDoS Protection**: Patterns run on the linear-time regular expression engine defined in `specs/spec.md` requirement 6. The configuration validator rejects a pattern that does not compile or that uses an unsupported feature (lookahead, lookbehind, backreferences) before writing to storage.
3. **Capture Persistence**: Any matched capture groups must be stored in the execution state for downstream consumption by extractors and mappers.

---

## 2. Configuration Schema (JSON)

Regex triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "regex",
      "pattern": "^https:\\/\\/[a-z0-9-]+\\.mycorp\\.com\\/app\\/v[0-9]+\\/.*[?&]env=dev",
      "caseSensitive": false
    }
  ]
}
```

### JSON Compatibility Contract
- When `type` is `"regex"`, `pattern` must be a valid regular expression string.
- Backslashes in regex must be properly escaped in JSON (e.g. `\\/`, `\\.`).
- `caseSensitive` is optional and defaults to `false`.
- Legacy configurations declaring `"trigger": { ... }` (singular) must be accepted and normalized.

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
    Then the trigger evaluation result must be true

  Scenario: Mismatch on non-conforming path
    Given a regex trigger with pattern "^https:\/\/[a-z0-9-]+\.mycorp\.com\/app\/v[0-9]+\/.*[?&]env=dev"
    When the active tab URL is "https://secure.mycorp.com/admin/settings"
    Then the trigger evaluation result must be false
```
