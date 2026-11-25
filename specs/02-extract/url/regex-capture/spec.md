# Specification: 02.1.2 - URL Regex Capture Group Extraction

## 1. Functional Requirements
1. **Target String Selection**: Regex captures can target the full URL string (`href`), the `hostname`, or the `pathname`.
2. **Positional Group Extraction**: Numbered capture groups (e.g., group index `1`, `2`) extract the matched sub-pattern into the target variable.
3. **Named Capture Groups**: Regex patterns containing named capture groups (e.g., `(?<subdomain>[a-z0-9-]+)`) can extract matches directly by name.
4. **Unmatched Groups**: If the regular expression matches but an optional capture group is empty, the `defaultValue` must be applied.
5. **Regex Engine**: Patterns run on the linear-time regular expression engine defined in `specs/spec.md` requirement 6.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "targetVariable": "MY_SUBDOMAIN",
      "source": "url",
      "pattern": "^([a-z0-9-]+)\\.service\\.com$",
      "key": "hostname",
      "captureIndex": 1,
      "defaultValue": "unknown-subdomain"
    }
  ]
}
```

### JSON Compatibility Contract
- `pattern` must be a valid regular expression containing at least one capture group.
- `captureIndex` defaults to `1` if omitted.
- `key` specifies the target URL property to match against (`href`, `hostname`, or `pathname`); defaults to `href`.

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
```
