# Specification: 02.2 - Web Storage Extraction

## 1. Functional Requirements
1. **Storage Mechanism Access**: Supports extracting values from both `window.localStorage` (`type: "local-storage"`) and `window.sessionStorage` (`type: "session-storage"`).
2. **Key-Scoped Reads**: The extension calls `getItem(key)` only for keys that a matching configuration references, and never lists the keys of a store (rule 6 in `specs/02-extract/spec.md`).
3. **Live Values**: A storage key that the page writes after it loads updates the indicators without a reload (`specs/02-extract/live-values/spec.md`).
4. **Browser Store Policy & Permission Boundaries**:
   - Content scripts execute within the target webpage origin context and read `window.localStorage` and `window.sessionStorage` directly under standard host permissions.
   - Per Chrome Web Store and Firefox Add-on Store Least-Privilege policies, reading web storage does not require broad permissions (such as `webRequest` or `debugger`), only host permissions matching target URLs.
5. **Sandbox & Security Restrictions**:
   - If browser security policies block storage access (e.g. cross-origin iframe sandboxing, opaque origins, or disabled third-party cookies/storage), the extractor must catch `SecurityError` / `DOMException` gracefully and apply `defaultValue` (or leave `undefined`) without throwing unhandled exceptions.
6. **JSON Path & Regex Capture**: Supports optional `jsonPath` (`specs/02-extract/storage/json-path/spec.md`) followed by optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).

---

## 2. Configuration Schema (JSON)

Extractions are declared as items within the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "type": "local-storage",
      "key": "current_environment",
      "defaultValue": "local",
      "targetVariable": "ENV"
    },
    {
      "type": "session-storage",
      "key": "active_role",
      "defaultValue": "viewer",
      "targetVariable": "ROLE"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"local-storage"` or `"session-storage"`.
- `key` is required (non-blank string `/\S/`) and names the storage key.
- `id`, `jsonPath` (`/\S/`), `capture` (`{ pattern: /\S/, group? }`), and `defaultValue` are optional.
- `targetVariable` is required, unique per configuration, and matches `^[a-zA-Z][a-zA-Z0-9_]*$`.
- If `defaultValue` is omitted and the value is missing, the variable stays `undefined` (never `""`). A key whose value is `""` stays `""`.
- Legacy camelCase `"localStorage"` / `"sessionStorage"`, `source`, and flat `pattern`/`captureIndex`/`captureName` fields are removed in v1.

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
    When a local-storage extractor reads key "current_environment" into "ENV"
    Then the variable "ENV" should equal "staging-west"

  Scenario: Extract key from sessionStorage
    Given the page sessionStorage has key "active_role" with value "super-admin"
    When a session-storage extractor reads key "active_role" into "ROLE"
    Then the variable "ROLE" should equal "super-admin"

  Scenario: Graceful fallback on sandboxed storage exception
    Given the active frame is sandboxed and throws SecurityError on localStorage access
    When a local-storage extractor attempts to read key "env" with defaultValue "fallback-env"
    Then the variable should be assigned "fallback-env"
    And no unhandled runtime error should be thrown

  Scenario: Missing key without defaultValue stays undefined
    Given the page localStorage has no key "current_environment"
    When a local-storage extractor reads key "current_environment" into "ENV" without defaultValue
    Then the variable "ENV" should not be defined
```
