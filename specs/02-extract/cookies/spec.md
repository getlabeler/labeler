# Specification: 02.3 - Cookie Value Extraction

## 1. Functional Requirements
1. **Cookie Parsing**: Queries first-party cookies for the active page domain matching a specified cookie name.
2. **Decoding**: Cookie values with URI encoding must be decoded automatically.
3. **Missing Cookie Handling**: If the cookie is not present, expired, or blocked by privacy controls, the `defaultValue` must be returned.
4. **Browser Store Policy & Permission Boundaries**:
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
      "targetVariable": "$MODE",
      "source": "cookie",
      "key": "account_mode",
      "defaultValue": "standard"
    }
  ]
}
```

### JSON Compatibility Contract
- When `source` is `"cookie"`, `key` is required and specifies the cookie name.
- `defaultValue` is optional. If it is omitted and the value is missing, the variable stays `undefined` (not set). A missing value is never changed to `""`. A value that exists but is empty is `""`. See rule 5 in `specs/02-extract/spec.md`.
- Legacy configurations declaring `"extractors": [ ... ]` are normalized to `"extractions": [ ... ]`.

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
