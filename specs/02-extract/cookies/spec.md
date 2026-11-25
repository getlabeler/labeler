# Specification: 02.3 - Cookie Value Extraction

## 1. Functional Requirements
1. **Cookie Parsing**: Queries first-party cookies for the active page domain matching a specified cookie name.
2. **Decoding**: Cookie values with URI encoding must be decoded automatically.
3. **Key-Scoped Reads**: The extension reads a cookie only when a matching configuration references its name. It scans `document.cookie` for that name and never builds a map of all cookies (rule 6 in `specs/02-extract/spec.md`).
4. **Live Values**: A cookie that the page writes after it loads updates the indicators without a reload (`specs/02-extract/live-values/spec.md`).
5. **Missing Cookie Handling**: If the cookie is not present, expired, or blocked by privacy controls, the `defaultValue` must be returned.
6. **Browser Store Policy & Permission Boundaries**:
   - Content scripts extract standard non-HttpOnly cookies via `document.cookie` within the target origin under matching host permissions.
   - HttpOnly cookies are inaccessible from client-side script contexts for security. Accessing HttpOnly cookies requires delegation to the background service worker using the `chrome.cookies` API with the `cookies` permission declared in `manifest.json`.
   - In compliance with Chrome Web Store and Firefox Add-on Store Least-Privilege policies, the extension must avoid broad cookie permissions where `document.cookie` extraction suffices, and must gracefully fail over to `defaultValue` when cookie access is restricted by user privacy settings.

---

## 2. Configuration Schema (JSON)

Cookie extractions are declared as items within the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "type": "cookie",
      "key": "account_mode",
      "defaultValue": "standard",
      "targetVariable": "MODE"
    }
  ]
}
```

### JSON Compatibility Contract
- When `type` is `"cookie"`, `key` is required and specifies the cookie name. The legacy `source: "cookie"` form is read when `type` is missing.
- The side panel editor shows a cookie extraction as a read-only row and saves it unchanged (`specs/06-user-interface/spec.md`).
- `defaultValue` is optional. If it is omitted and the value is missing, the variable stays `undefined` (not set). A missing value is never changed to `""`. A value that exists but is empty is `""`. See rule 5 in `specs/02-extract/spec.md`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @cookies
Feature: Cookie Value Extraction
  As a rule creator
  I want to extract values from session cookies
  So that user account types, feature flags, or environment overrides set in cookies can trigger labels

  Scenario: Extract standard document cookie
    Given the page has cookie "account_mode=impersonation"
    When an extractor reads cookie "account_mode" into variable "$MODE"
    Then the variable "$MODE" should equal "impersonation"

  Scenario: Cookie not present
    Given the page has no cookie named "tenant_id"
    When an extractor reads cookie "tenant_id" into "$TENANT" with defaultValue "default-tenant"
    Then the variable "$TENANT" should equal "default-tenant"

  Scenario: Graceful fallback when cookie access is blocked
    Given third-party cookie restrictions or browser privacy mode blocks cookie reads
    When an extractor attempts to read cookie "session_env" with defaultValue "prod-fallback"
    Then the variable should be assigned "prod-fallback"
    And no unhandled runtime error should be thrown
```
