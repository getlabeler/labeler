# Specification: 02.3 - Cookie Value Extraction

## 1. Functional Requirements
1. **Cookie Parsing**: Queries first-party cookies for the active page domain matching a specified cookie name (`key`).
2. **Decoding**: Cookie values with URI encoding must be decoded automatically. A value with malformed percent-encoding is used as it is, without decoding.
3. **Key-Scoped Reads**: The extension reads a cookie only when a matching configuration references its name. It scans `document.cookie` for that name and never builds a map of all cookies (rule 6 in `specs/02-extract/spec.md`).
4. **Live Values**: A cookie that the page writes after it loads updates the indicators without a reload (`specs/02-extract/live-values/spec.md`).
5. **Missing Cookie Handling**: If the cookie is not present, expired, or blocked by privacy controls, `defaultValue` is returned if set; otherwise the variable stays `undefined`.
6. **JSON Path and Capture**: The steps are always applied in this order: decode the value, then apply the optional `jsonPath` (`specs/02-extract/storage/json-path/spec.md`, same rules as storage), then apply the optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).
   - When the pattern does not match, the requested group does not exist, or the selected group does not take part in the match, the value is missing and `defaultValue` applies.
   - An invalid pattern is logged (without logging the cookie value), the value is missing, and `defaultValue` applies. The host page never breaks.
   - Example (a cloud console that stores the signed-in identity as URL-encoded JSON): cookie `console-userInfo` = `%7B%22arn%22%3A%22arn%3Aaws%3Aiam%3A%3A123456789012%3Auser%2Fdev-admin%22%7D`, `jsonPath: "arn"`, `capture: { pattern: "^arn:aws[\\w-]*:[^:]*::(\\d{12}):" }` gives `123456789012`.
7. **Browser Store Policy & Permission Boundaries**:
   - Content scripts extract standard non-HttpOnly cookies via `document.cookie` within the target origin under matching host permissions.
   - HttpOnly cookies are inaccessible from client-side script contexts for security. Accessing HttpOnly cookies would require the `cookies` permission and background API delegation, which is **deliberately excluded** to comply with Web Store Least-Privilege policies and eliminate high-risk review delays.
   - The extension must never declare the `"cookies"` permission in `manifest.json`. Key-scoped `document.cookie` extraction suffices for client-accessible state, and missing or restricted cookies gracefully resolve to `defaultValue` (or `undefined`).
   - An HttpOnly cookie is treated exactly as a missing cookie: the extraction gives `defaultValue`, or `undefined` when there is no `defaultValue`.
   - The side panel editor tells the user that HttpOnly cookies cannot be read (`specs/06-user-interface/spec.md`, Stage 2: Cookie source).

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
    },
    {
      "type": "cookie",
      "key": "console-userInfo",
      "jsonPath": "arn",
      "capture": {
        "pattern": "^arn:aws[\\w-]*:[^:]*::(\\d{12}):",
        "group": 1
      },
      "defaultValue": "unknown",
      "targetVariable": "ACCOUNT_ID"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"cookie"`.
- `key` is required (non-blank string `/\S/`) and specifies the cookie name.
- `id`, `jsonPath` (`/\S/`), `capture` (`{ pattern: /\S/, group? }`), and `defaultValue` are optional.
- `targetVariable` is required, unique per configuration, and matches `^[a-zA-Z][a-zA-Z0-9_]*$`.
- Legacy `source: "cookie"` and flat `pattern`/`captureIndex`/`captureName` fields are removed in v1.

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
    When a cookie extractor reads key "account_mode" into variable "MODE"
    Then the variable "MODE" should equal "impersonation"

  Scenario: Cookie not present
    Given the page has no cookie named "tenant_id"
    When a cookie extractor reads key "tenant_id" into "TENANT" with defaultValue "default-tenant"
    Then the variable "TENANT" should equal "default-tenant"

  Scenario: Graceful fallback when cookie access is blocked
    Given third-party cookie restrictions or browser privacy mode blocks cookie reads
    When a cookie extractor attempts to read key "session_env" with defaultValue "prod-fallback"
    Then the variable should be assigned "prod-fallback"
    And no unhandled runtime error should be thrown

  Scenario: Account ID from a URL-encoded JSON identity cookie
    Given the page has cookie "console-userInfo" whose value is the URL-encoded JSON {"arn":"arn:aws:iam::123456789012:user/dev-admin","alias":"acme-dev"}
    When a cookie extractor reads key "console-userInfo" with jsonPath "arn" and capture pattern "^arn:aws[\w-]*:[^:]*::(\d{12}):" into "ACCOUNT_ID"
    Then the variable "ACCOUNT_ID" should equal "123456789012"

  Scenario: Assumed-role identity gives the same account ID
    Given the page has cookie "console-userInfo" whose value is the URL-encoded JSON {"arn":"arn:aws:sts::210987654321:assumed-role/Admin/session"}
    When a cookie extractor reads key "console-userInfo" with jsonPath "arn" and capture pattern "^arn:aws[\w-]*:[^:]*::(\d{12}):" into "ACCOUNT_ID"
    Then the variable "ACCOUNT_ID" should equal "210987654321"

  Scenario: Pattern that does not match applies the default
    Given the page has cookie "console-userInfo" whose value is the URL-encoded JSON {"arn":"not-an-arn"}
    When a cookie extractor reads it with jsonPath "arn", the account capture pattern and defaultValue "unknown"
    Then the variable "ACCOUNT_ID" should equal "unknown"

  Scenario: HttpOnly cookie is never read
    Given the server set cookie "console-session" with the HttpOnly flag
    When a cookie extractor reads key "console-session" into "SESSION" with defaultValue "hidden"
    Then the variable "SESSION" should equal "hidden"
    And the extension manifest does not declare the "cookies" permission

  Scenario: Account ID label on a cloud console page
    Given a configuration for the cloud console host with the account ID cookie extraction
    And a lookup transformation that maps "123456789012" to "dev" and "999988887777" to "prod"
    And a banner action with text "Account {{$ACCOUNT_ID}} ({{$ENV}})"
    When the user opens the console signed in to account "999988887777"
    Then the banner shows "Account 999988887777 (prod)"
    When the page changes the "console-userInfo" cookie to account "123456789012" without a reload
    Then the banner shows "Account 123456789012 (dev)"
```
