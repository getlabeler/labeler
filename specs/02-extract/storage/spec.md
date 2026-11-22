# Specification: 02.2 - Web Storage Extraction

## 1. Functional Requirements
1. **Storage Mechanism Access**: Supports extracting values from both `localStorage` and `sessionStorage`.
2. **Dynamic Reactivity**: When client page scripts update storage keys in the active tab, the extractor must detect the change and trigger re-evaluation of dependent labels.
3. **Browser Store Policy & Permission Boundaries**:
   - Content scripts execute within the target webpage origin context and read `window.localStorage` and `window.sessionStorage` directly under standard host permissions.
   - Per Chrome Web Store and Firefox Add-on Store Least-Privilege policies, reading web storage does not require broad permissions (such as `webRequest` or `debugger`), but requires host permissions matching target URLs.
4. **Sandbox & Security Restrictions**:
   - If browser security policies block storage access (e.g. cross-origin iframe sandboxing, opaque origins, or disabled third-party cookies/storage), the extractor must catch `SecurityError` / `DOMException` gracefully and apply the configured `defaultValue` without throwing unhandled exceptions.

---

## 2. Configuration Schema (JSON)

Extractions are declared as items within the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "targetVariable": "$ENV",
      "source": "localStorage",
      "key": "current_environment",
      "defaultValue": "local"
    },
    {
      "targetVariable": "$ROLE",
      "source": "sessionStorage",
      "key": "active_role",
      "defaultValue": "viewer"
    }
  ]
}
```

### JSON Compatibility Contract
- `source` must be either `"localStorage"` or `"sessionStorage"`.
- `key` is required and indicates the storage key string.
- `defaultValue` is optional. If it is omitted and the value is missing, the variable stays `undefined` (not set). A missing value is never changed to `""`. A value that exists but is empty is `""`. See rule 5 in `specs/02-extract/spec.md`.
- Legacy configurations declaring `"extractors": [ ... ]` are normalized to `"extractions": [ ... ]`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @storage
Feature: Web Storage Extraction
  As a rule creator
  I want to read keys from localStorage and sessionStorage
  So that I can label single-page applications that store state in browser memory

  Scenario: Extract flat string key from localStorage
    Given the page localStorage has key "current_environment" with value "staging-west"
    When an extractor reads localStorage key "current_environment" into "$ENV"
    Then the variable "$ENV" should equal "staging-west"

  Scenario: Extract key from sessionStorage
    Given the page sessionStorage has key "active_role" with value "super-admin"
    When an extractor reads sessionStorage key "active_role" into "$ROLE"
    Then the variable "$ROLE" should equal "super-admin"

  Scenario: Graceful fallback on sandboxed storage exception
    Given the active frame is sandboxed and throws SecurityError on localStorage access
    When an extractor attempts to read key "env" with defaultValue "fallback-env"
    Then the variable should be assigned "fallback-env"
    And no unhandled runtime error should be thrown

  Scenario: Re-evaluate when storage key changes dynamically
    Given an active label using variable "$ENV" from localStorage key "current_environment"
    When the page scripts update localStorage key "current_environment" to "production"
    Then the variable "$ENV" should be updated to "production"
    And the active indicators should re-render with the new value
```
