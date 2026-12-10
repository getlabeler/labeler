# Specification: 02.2 - Web Storage Extraction

## 1. Functional Requirements
1. **Storage Mechanism Access**: Supports extracting values from both `localStorage` and `sessionStorage`.
2. **Key-Scoped Reads**: The extension calls `getItem(key)` only for keys that a matching configuration references, and never lists the keys of a store (rule 6 in `specs/02-extract/spec.md`).
3. **Live Values**: A storage key that the page writes after it loads updates the indicators without a reload (`specs/02-extract/live-values/spec.md`).
4. **Browser Store Policy & Permission Boundaries**:
   - Content scripts execute within the target webpage origin context and read `window.localStorage` and `window.sessionStorage` directly under standard host permissions.
   - Per Chrome Web Store and Firefox Add-on Store Least-Privilege policies, reading web storage does not require broad permissions (such as `webRequest` or `debugger`), but requires host permissions matching target URLs.
5. **Sandbox & Security Restrictions**:
   - If browser security policies block storage access (e.g. cross-origin iframe sandboxing, opaque origins, or disabled third-party cookies/storage), the extractor must catch `SecurityError` / `DOMException` gracefully and apply the configured `defaultValue` without throwing unhandled exceptions.

---

## 2. Configuration Schema (JSON)

Extractions are declared as items within the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "type": "localStorage",
      "key": "current_environment",
      "defaultValue": "local",
      "targetVariable": "ENV"
    },
    {
      "type": "sessionStorage",
      "key": "active_role",
      "defaultValue": "viewer",
      "targetVariable": "ROLE"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be either `"localStorage"` or `"sessionStorage"`. It matches case-insensitively.
- `source` is a legacy alias for `type`. The engine reads it when `type` is missing (for example `{ "source": "sessionStorage", "key": "active_role", "targetVariable": "ROLE" }`). A save from the editor writes `type` and removes `source`.
- `key` is required and must not be empty. It indicates the storage key string.
- `jsonPath` is optional (`specs/02-extract/storage/json-path/spec.md`). `pattern`, `captureIndex` and `captureName` are optional and apply the shared pattern capture rules (`specs/02-extract/spec.md` rule 7) to the value after the JSON Path.
- `defaultValue` is optional. If it is omitted and the value is missing, the variable stays `undefined` (not set). A missing value is never changed to `""`. A value that exists but is empty is `""`. See rule 5 in `specs/02-extract/spec.md`.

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

  Scenario: Legacy source field is read as the type
    Given the page sessionStorage has key "active_role" with value "viewer"
    And an extraction { "source": "sessionStorage", "key": "active_role", "targetVariable": "ROLE" }
    When the extraction stage runs
    Then the variable "$ROLE" should equal "viewer"

  Scenario: Missing key without defaultValue stays undefined
    Given the page localStorage has no key "current_environment"
    When an extractor reads localStorage key "current_environment" into "$ENV" without defaultValue
    Then the variable "$ENV" should not be defined
```
