# Specification: 02.1.2 - URL Regex Capture Group Extraction

## 1. Functional Requirements
1. **Target String Selection**: Regex captures can target the full URL string (`href`), the `hostname`, the `pathname`, the `port`, or the `hash`.
2. **Positional Group Extraction**: Numbered capture groups (`captureIndex`) extract the whole match (`0`) or a specific numbered capture group (`1`, `2`, …) into the target variable.
3. **Named Capture Groups**: Regex patterns containing named capture groups (e.g., `(?<subdomain>[a-z0-9-]+)` or `(?P<subdomain>[a-z0-9-]+)`) extract matches by name using `captureName`. When both `captureName` and `captureIndex` are set, `captureName` takes precedence.
4. **Default Selection**: When neither `captureName` nor `captureIndex` is set, the extractor returns capture group `1` if the pattern has capture groups, or the whole match (`0`) when the pattern has no groups.
5. **Unmatched Groups**: If the regular expression does not match, the requested index or name does not exist, or an optional capture group did not take part in the match, the value is `undefined` and `defaultValue` applies. A group that participated and matched `""` yields `""`.
6. **Regex Engine & Shared Behavior**: Patterns run on the linear-time regular expression engine defined in `specs/spec.md` requirement 6, using the same shared pattern-capture rules as all pattern-bearing extractions (`specs/02-extract/spec.md` rule 7).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "targetVariable": "MY_SUBDOMAIN",
      "type": "url",
      "pattern": "^([a-z0-9-]+)\\.service\\.com$",
      "key": "hostname",
      "captureIndex": 1,
      "defaultValue": "unknown-subdomain"
    },
    {
      "targetVariable": "DEP_ID",
      "type": "url",
      "pattern": "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)",
      "captureName": "dep",
      "defaultValue": "none"
    }
  ]
}
```

### JSON Compatibility Contract
- `pattern` is a regular expression evaluated on the shared RE2 engine.
- `captureIndex` is optional (integer ≥ 0; `0` = whole match, `N >= 1` = numbered capture group `N`).
- `captureName` is optional (string matching `^[A-Za-z0-9_]+$`). Takes precedence over `captureIndex` when both are provided.
- When both `captureName` and `captureIndex` are omitted, group `1` is used if the pattern has capture groups, otherwise the whole match.
- `key` specifies the target URL property to match against (`href`, `hostname`, `pathname`, `port`, or `hash`); defaults to `href` when `pattern` is set.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @url @regex-capture
Feature: URL Regex Capture Extraction
  As a rule creator
  I want to extract subdomains and path IDs using regular expression capture groups
  So that arbitrary URL patterns can populate user-defined variables

  Scenario: Extract subdomain via positional capture group
    Given the page URL is "https://billing-uat.service.com/dashboard"
    And an extractor configured with:
      | key            | hostname                     |
      | pattern        | ^([a-z0-9-]+)\.service\.com$ |
      | captureIndex   | 1                            |
      | targetVariable | MY_SUBDOMAIN                 |
    When the extractor processes the URL
    Then the variable "$MY_SUBDOMAIN" should equal "billing-uat"

  Scenario: Extract tenant and entity ID via regex capture
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And an extractor configured with pattern "^https:\/\/cloud\.io\/tenants\/([^\/]+)\/deployments\/([^\/]+)"
    When capture group 1 is extracted into "$TENANT" and group 2 into "$DEP_ID"
    Then the variable "$TENANT" should equal "acme-corp"
    And the variable "$DEP_ID" should equal "dep-9821"

  Scenario: Extract whole match with captureIndex 0
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And an extractor configured with pattern "/tenants/([^/]+)/deployments/([^/?#]+)" and captureIndex 0
    When the extractor processes the URL into "$FULL_SEGMENT"
    Then the variable "$FULL_SEGMENT" should equal "/tenants/acme-corp/deployments/dep-9821"

  Scenario: Extract named capture group with captureName
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And an extractor configured with pattern "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)" and captureName "dep"
    When the extractor processes the URL into "$DEP_ID"
    Then the variable "$DEP_ID" should equal "dep-9821"

  Scenario: Out-of-range or non-participating capture group applies defaultValue
    Given the page URL is "https://cloud.io/tenants/acme-corp"
    And an extractor configured with pattern "/tenants/([^/]+)(?:/deployments/([^/?#]+))?", captureIndex 2, and defaultValue "none"
    When the extractor processes the URL into "$DEP_ID"
    Then the variable "$DEP_ID" should equal "none"
```
