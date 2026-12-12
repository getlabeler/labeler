# Specification: 02.3 - Query Parameter Extraction

## 1. Functional Requirements

1. **Parameter Key Lookup**: Queries the active URL search parameters (`window.location.search`) for a specified parameter key name (`key`).
2. **Target Variable Assignment**: Assigns the parameter's decoded value to the unique user-provided `targetVariable`.
3. **URL Percent-Decoding**:
   - Parameter values containing URL percent-encoding (e.g. `%20` for spaces, `%26` for `&`, `%40` for `@`) are automatically decoded into plain text.
4. **Duplicate Parameter Resolution**:
   - In the presence of multiple parameters sharing the exact same key name (e.g., `?tag=alpha&tag=beta`), the extraction assigns the first occurrence (`alpha`).
5. **Internal Storage & Optional Representation (`undefined` vs `""`)**:
   - All extracted variables are internally stored as optional (`string | undefined`).
   - **Valueless Parameter (Present & Empty)**: If a parameter key is present without an assigned value (e.g., `https://example.com/page?preview` or `?preview=`), the extracted value is `""` (empty string). The variable **is defined** with value `""` and `defaultValue` does not apply.
   - **Missing Parameter (Not Set)**: If the requested `key` does not exist in the URL query string:
     - If `defaultValue` is configured, the variable is assigned `defaultValue`.
     - If `defaultValue` is omitted, the variable remains **`undefined`** (not set).
6. **Optional Regex Capture**: Supports the shared `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "query",
      "key": "tenant",
      "targetVariable": "TENANT_NAME",
      "defaultValue": "public"
    },
    {
      "type": "query",
      "key": "cluster",
      "targetVariable": "CLUSTER_ID"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"query"`.
- `key` is required and must be a non-blank string (`/\S/`).
- `targetVariable` is required, unique per configuration, and must match `^[a-zA-Z][a-zA-Z0-9_]*$`.
- `id`, `capture`, and `defaultValue` are optional.
- Legacy `type: "query_parameter"` and `paramKey` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @query-parameter
Feature: Query Parameter Extraction Engine
  As a rule creator
  I want to read query parameter values from the active URL
  So that I can label accounts, tenant IDs, environments, or feature flags passed via query parameters

  Scenario: Extract single query parameter
    Given the page URL is "https://platform.io/app?env=staging&cluster=eu-central"
    When a query extractor reads key "env" into variable "TARGET_ENV"
    Then the variable "TARGET_ENV" should equal "staging"

  Scenario: Extract URL-encoded parameter value
    Given the page URL is "https://platform.io/app?accountName=Acme%20Corporation%20LLC"
    When a query extractor reads key "accountName" into variable "ACCOUNT_NAME"
    Then the variable "ACCOUNT_NAME" should equal "Acme Corporation LLC"

  Scenario: Valueless query parameter evaluates to empty string and is defined
    Given the page URL is "https://platform.io/app?debug"
    When a query extractor reads key "debug" into variable "DEBUG_FLAG"
    Then the variable "DEBUG_FLAG" should equal ""
    And the variable "DEBUG_FLAG" should be defined

  Scenario: Valueless query parameter with equals sign evaluates to empty string
    Given the page URL is "https://platform.io/app?debug="
    When a query extractor reads key "debug" into variable "DEBUG_FLAG"
    Then the variable "DEBUG_FLAG" should equal ""
    And the variable "DEBUG_FLAG" should be defined

  Scenario: Missing query parameter without defaultValue remains undefined
    Given the page URL is "https://platform.io/app"
    When a query extractor reads key "profile" into "USER_PROFILE" without defaultValue
    Then the variable "USER_PROFILE" should not be defined

  Scenario: Missing query parameter with defaultValue assigns fallback
    Given the page URL is "https://platform.io/app"
    When a query extractor reads key "profile" into "USER_PROFILE" with defaultValue "guest"
    Then the variable "USER_PROFILE" should equal "guest"

  Scenario: Duplicate query parameter resolves to first occurrence
    Given the page URL is "https://platform.io/items?category=hardware&category=software"
    When a query extractor reads key "category" into "ITEM_CAT"
    Then the variable "ITEM_CAT" should equal "hardware"
```
