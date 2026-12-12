# Specification: 01.2 - Regex Trigger Matching

## 1. Functional Requirements
1. **Explicit Target Selection**: Regular expressions are evaluated against the exact URL component selected by `target`:
   - `"url"` (default): full URL (`window.location.href`).
   - `"host"`: hostname (`window.location.hostname`).
   - `"path"`: pathname (`window.location.pathname`).
   - Patterns targeting only a pathname (such as `^/admin/`) must specify `"target": "path"`. The engine never tests multiple URL strings implicitly.
2. **Case Sensitivity**: Matching is case-insensitive by default (`caseSensitive: false`). Setting `caseSensitive: true` enables case-sensitive matching.
3. **ReDoS Protection**: Patterns run on the linear-time regular expression engine (RE2) defined in `specs/spec.md` requirement 6. Layer 2 validation rejects any pattern that does not compile or uses unsupported features (lookahead, lookbehind, backreferences).

---

## 2. Configuration Schema (JSON)

Regex triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "regex",
      "target": "url",
      "pattern": "^https://[a-z0-9-]+\\.mycorp\\.com/app/v[0-9]+/.*[?&]env=dev",
      "caseSensitive": false
    },
    {
      "type": "regex",
      "target": "path",
      "pattern": "^/admin/"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"regex"`.
- `pattern` is required and must be a non-blank string (`/\S/`) that compiles on the RE2 engine (Layer 2 error if invalid).
- `target` is optional: `"url"`, `"host"`, or `"path"` (default `"url"`).
- `caseSensitive` is optional (boolean, default `false`).
- Unknown properties are rejected.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @regex
Feature: Regex Trigger Matching
  As an advanced user
  I want to match pages using regular expressions against the URL, host, or path
  So that I can target complex path structures and query parameters unambiguously

  Scenario: Match full URL with path and query parameters
    Given a regex trigger with target "url" and pattern "^https://[a-z0-9-]+\.mycorp\.com/app/v[0-9]+/.*[?&]env=dev"
    When the active tab URL is "https://secure.mycorp.com/app/v2/dashboard?user=12&env=dev"
    Then the trigger evaluation result must be true

  Scenario: Match pathname explicitly with target "path"
    Given a regex trigger with target "path" and pattern "^/admin/"
    When the active tab URL is "https://secure.mycorp.com/admin/settings"
    Then the trigger evaluation result must be true

  Scenario: Path-anchored pattern does not match full URL when target is default "url"
    Given a regex trigger with no target and pattern "^/admin/"
    When the active tab URL is "https://secure.mycorp.com/admin/settings"
    Then the trigger evaluation result must be false

  Scenario: Mismatch on non-conforming path
    Given a regex trigger with target "url" and pattern "^https://[a-z0-9-]+\.mycorp\.com/app/v[0-9]+/.*[?&]env=dev"
    When the active tab URL is "https://secure.mycorp.com/admin/settings"
    Then the trigger evaluation result must be false
```
