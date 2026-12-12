# Specification: 02.5 - Meta Tag Extraction

## 1. Functional Requirements
1. **Purpose**: Many sites put the signed-in identity or the current workspace in a `<meta>` element in the page head. The site sends this element with the page, so the page itself can read it, even when the same value is only in an HttpOnly cookie. Example: when a user is signed in, GitHub sends `<meta name="user-login" content="octocat">` on every page.
2. **Element Lookup**:
   - The extractor finds `<meta>` elements in the document head whose `name` attribute is exactly `key`. When `attribute` is `"property"`, it uses the `property` attribute instead (for example `og:site_name`).
   - The comparison is exact and case-sensitive. `key` is a literal attribute value. It is never read as a CSS selector or a pattern, so characters such as `"`, `]`, `,` and `*` in `key` have no special meaning.
   - When more than one element matches, the first element in document order is used.
   - Elements outside the document head are ignored.
3. **Value**: The value is the `content` attribute of the element, as the page has it. It is not URL-decoded and not trimmed.
   - When no element matches, or the element has no `content` attribute, the value is missing and `defaultValue` applies (rule 5 in `specs/02-extract/spec.md`).
   - When the element has `content=""`, the value is `""` (defined and empty). `defaultValue` does not apply. A predicate can test for it with `$VAR == ''`.
4. **JSON Path & Capture**: Optional `jsonPath` (`specs/02-extract/storage/json-path/spec.md`) is applied first (for sites such as AWS Console that embed JSON in a `<meta>` `content` attribute), followed by optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7). No match, a missing/unmatched group, malformed JSON, or an invalid pattern makes the value missing, so `defaultValue` applies. The host page never breaks.
5. **Key-Scoped Reads**: The extension reads a meta element only when a configuration with a matching trigger references its `key` (rule 6 in `specs/02-extract/spec.md`). It never lists all meta elements of the page and never builds a map of them.
6. **Live Values**: Single-page sites can change the head without a reload, for example when the user switches accounts or the site swaps the page with client-side navigation. The referenced meta keys are watched keys, and a changed value updates the indicators without a reload (`specs/02-extract/live-values/spec.md`).
7. **Permission Boundaries**:
   - The content script reads the page DOM that it already has access to under the existing host permissions. Meta extraction adds no permission to the manifest.
   - The extension adds no script to the page's main world and does not change the page DOM to read a meta element.
8. **Privacy**: Some meta elements hold secrets, for example `csrf-token`. The extension reads only the keys that a configuration names. A log message about a meta extraction never includes the value. It names the target variable, as the other extraction types do.
9. **Fail Gracefully**: A read that throws is counted as a missing value, so `defaultValue` applies. A read never throws into the page.

---

## 2. Configuration Schema (JSON)

Meta tag extractions are items in the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "type": "meta",
      "key": "user-login",
      "defaultValue": "signed out",
      "targetVariable": "user_name"
    },
    {
      "type": "meta",
      "key": "og:site_name",
      "attribute": "property",
      "targetVariable": "SITE"
    },
    {
      "type": "meta",
      "key": "awsc-mezz-data",
      "jsonPath": "accountId",
      "targetVariable": "AWS_ACCOUNT"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"meta"`.
- `key` is required (non-blank string `/\S/`).
- `attribute` is optional: `"name"` or `"property"` (default `"name"`).
- `id`, `jsonPath` (`/\S/`), `capture` (`{ pattern: /\S/, group? }`), and `defaultValue` are optional.
- `targetVariable` is required, unique per configuration, and matches `^[a-zA-Z][a-zA-Z0-9_]*$`.
- Legacy `metaAttribute`, `source: "meta"`, and flat `pattern`/`captureIndex`/`captureName` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @meta-tag
Feature: Meta Tag Extraction
  As a rule creator
  I want to read a value that the site puts in a meta element
  So that I can show the signed-in account when the site keeps it in an HttpOnly cookie

  Scenario: Read the signed-in user from a name meta element
    Given the page head has <meta name="user-login" content="octocat">
    When a meta extractor reads key "user-login" into "user_name"
    Then the variable "user_name" should equal "octocat"

  Scenario: Banner shows the signed-in user
    Given a configuration for "github.com" that reads meta "user-login" into "user_name" with defaultValue "signed out"
    And a banner action with text "user: {{$user_name}}"
    And the page head has <meta name="user-login" content="octocat">
    When the user opens the page
    Then the banner shows "user: octocat"

  Scenario: Missing meta element applies the default
    Given the page head has no meta element with name "user-login"
    When a meta extractor reads key "user-login" into "user_name" with defaultValue "signed out"
    Then the variable "user_name" should equal "signed out"

  Scenario: Missing meta element without a default is undefined
    Given the page head has no meta element with name "user-login"
    When a meta extractor reads key "user-login" into "user_name"
    Then the variable "user_name" should not be defined

  Scenario: Empty content is an empty string, not missing
    Given the page head has <meta name="user-login" content="">
    When a meta extractor reads key "user-login" into "user_name" with defaultValue "signed out"
    Then the variable "user_name" should equal ""
    And the variable "user_name" should be defined

  Scenario: Element without a content attribute applies the default
    Given the page head has <meta name="user-login">
    When a meta extractor reads key "user-login" into "user_name" with defaultValue "signed out"
    Then the variable "user_name" should equal "signed out"

  Scenario: Read a property meta element
    Given the page head has <meta property="og:site_name" content="Acme Docs">
    When a meta extractor reads key "og:site_name" with attribute "property" into "SITE"
    Then the variable "SITE" should equal "Acme Docs"

  Scenario: The name attribute does not match a property element
    Given the page head has <meta property="og:site_name" content="Acme Docs">
    When a meta extractor reads key "og:site_name" into "SITE" with defaultValue "none"
    Then the variable "SITE" should equal "none"

  Scenario: The first matching element wins
    Given the page head has <meta name="tenant" content="acme"> followed by <meta name="tenant" content="globex">
    When a meta extractor reads key "tenant" into "TENANT"
    Then the variable "TENANT" should equal "acme"

  Scenario: The name comparison is case-sensitive
    Given the page head has <meta name="User-Login" content="octocat">
    When a meta extractor reads key "user-login" into "user_name" with defaultValue "signed out"
    Then the variable "user_name" should equal "signed out"

  Scenario: Meta elements outside the head are ignored
    Given the page body has <meta name="user-login" content="intruder">
    And the page head has no meta element with name "user-login"
    When a meta extractor reads key "user-login" into "user_name" with defaultValue "signed out"
    Then the variable "user_name" should equal "signed out"

  Scenario: The key is never read as a selector
    Given the page head has <meta name="user-login" content="octocat">
    When a meta extractor reads key "user-login\"], meta[name" into "user_name" with defaultValue "none"
    Then the variable "user_name" should equal "none"
    And no error should reach the page

  Scenario: JSON path reads structured JSON inside a meta content attribute
    Given the page head has <meta name="awsc-mezz-data" content='{"accountId":"123456789012"}'>
    When a meta extractor reads key "awsc-mezz-data" with jsonPath "accountId" into "AWS_ACCOUNT"
    Then the variable "AWS_ACCOUNT" should equal "123456789012"

  Scenario: Capture pattern keeps part of the value
    Given the page head has <meta name="workspace" content="acme/prod-eu">
    When a meta extractor reads key "workspace" with capture pattern "/(.+)$" into "ENV"
    Then the variable "ENV" should equal "prod-eu"

  Scenario: Invalid capture pattern applies the default at runtime
    Given the page head has <meta name="workspace" content="acme/prod-eu">
    When a meta extractor reads key "workspace" with capture pattern "(" into "ENV" with defaultValue "unknown"
    Then the variable "ENV" should equal "unknown"
    And no error should reach the page

  @key-scoped
  Scenario: Only the referenced meta element is read
    Given the page head has meta elements "user-login" and "csrf-token"
    And the matching configuration reads meta "user-login"
    When the page is evaluated
    Then only the meta element "user-login" should be read
    And no log message should contain the value of a meta element

  @live-values
  Scenario: Account switch without a reload
    Given the banner shows "user: octocat"
    When the page changes the content of <meta name="user-login"> to "hubot" without a reload
    Then the banner should show "user: hubot" within 3 s

  @live-values
  Scenario: Client-side navigation replaces the head
    Given the banner shows "user: octocat"
    When the site replaces the head with a new head that has <meta name="user-login" content="">
    Then the banner should show "user: " within 3 s

  Scenario: No new permission
    Given the extension is built
    Then the manifest declares no permission that it did not declare before meta extraction
```
