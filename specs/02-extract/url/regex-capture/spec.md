# Specification: 02.1.2 - Regex Capture Group Extraction (`capture`)

## 1. Functional Requirements
1. **Universal Applicability**: Every extraction type (`domain`, `subdomain`, `url`, `query`, `cookie`, `local-storage`, `session-storage`, `meta`) supports the optional `capture: { pattern, group? }` object. On `url` extractions, `part` selects the target URL component (`href`, `hostname`, `pathname`, `port`, or `hash`).
2. **Positional Group Extraction**: When `capture.group` is a non-negative integer (`0`, `1`, `2`, …), `0` selects the whole match and `N >= 1` selects numbered capture group `N`.
3. **Named Capture Groups**: When `capture.group` is a string matching `^[A-Za-z0-9_]+$`, it extracts the matching named capture group (`(?<name>...)` or `(?P<name>...)`). Using one `group` field makes it structurally impossible to specify both a positional index and a group name at once.
4. **Default Selection**: When `capture.group` is omitted, the extractor returns capture group `1` if the pattern has capture groups, or the whole match (`0`) when the pattern has no groups.
5. **Unmatched Groups**: If the regular expression does not match, the requested index or name does not exist, or an optional capture group did not take part in the match, the value is `undefined` and `defaultValue` applies. A group that participated and matched `""` yields `""`.
6. **Regex Engine & Validation**: `capture.pattern` runs on the linear-time RE2 engine defined in `specs/spec.md` requirement 6. Layer 2 rejects invalid or unsupported RE2 patterns.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "url",
      "part": "hostname",
      "capture": {
        "pattern": "^([a-z0-9-]+)\\.service\\.com$",
        "group": 1
      },
      "targetVariable": "MY_SUBDOMAIN",
      "defaultValue": "unknown-subdomain"
    },
    {
      "type": "url",
      "part": "pathname",
      "capture": {
        "pattern": "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)",
        "group": "dep"
      },
      "targetVariable": "DEP_ID",
      "defaultValue": "none"
    }
  ]
}
```

### JSON Compatibility Contract
- `capture` is an optional strict object on any extraction:
  - `pattern` (required non-blank string `/\S/`): RE2 regular expression (validated in Layer 2).
  - `group` (optional): integer ≥ 0 OR string matching `^[A-Za-z0-9_]+$`.
- Legacy flat `pattern`, `captureIndex`, and `captureName` fields are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @url @regex-capture
Feature: Regex Capture Extraction
  As a rule creator
  I want to extract substrings using regular expression capture groups on any extraction
  So that arbitrary URL, cookie, storage, or meta patterns can populate user-defined variables

  Scenario: Extract subdomain via positional capture group
    Given the page URL is "https://billing-uat.service.com/dashboard"
    And a url extractor with part "hostname", capture pattern "^([a-z0-9-]+)\.service\.com$", capture group 1, and targetVariable "MY_SUBDOMAIN"
    When the extractor processes the URL
    Then the variable "MY_SUBDOMAIN" should equal "billing-uat"

  Scenario: Extract tenant and entity ID via regex capture
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And a url extractor with part "href", capture pattern "^https://cloud\.io/tenants/([^/]+)/deployments/([^/]+)"
    When capture group 1 is extracted into "TENANT" and group 2 into "DEP_ID"
    Then the variable "TENANT" should equal "acme-corp"
    And the variable "DEP_ID" should equal "dep-9821"

  Scenario: Extract whole match with capture group 0
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And a url extractor with part "pathname", capture pattern "/tenants/([^/]+)/deployments/([^/?#]+)", and capture group 0
    When the extractor processes the URL into "FULL_SEGMENT"
    Then the variable "FULL_SEGMENT" should equal "/tenants/acme-corp/deployments/dep-9821"

  Scenario: Extract named capture group with string capture group
    Given the page URL is "https://cloud.io/tenants/acme-corp/deployments/dep-9821"
    And a url extractor with part "pathname", capture pattern "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)", and capture group "dep"
    When the extractor processes the URL into "DEP_ID"
    Then the variable "DEP_ID" should equal "dep-9821"

  Scenario: Out-of-range or non-participating capture group applies defaultValue
    Given the page URL is "https://cloud.io/tenants/acme-corp"
    And a url extractor with part "pathname", capture pattern "/tenants/([^/]+)(?:/deployments/([^/?#]+))?", capture group 2, and defaultValue "none"
    When the extractor processes the URL into "DEP_ID"
    Then the variable "DEP_ID" should equal "none"
```
