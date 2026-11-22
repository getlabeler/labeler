# Specification: 02.3 - Query Parameter Extraction

## 1. Functional Requirements

1. **Parameter Key Lookup**: Queries the active URL search parameters (`window.location.search`) for a specified parameter key name (`paramKey`).
2. **Target Variable Assignment**: Assigns the parameter's decoded value to the user-provided variable name.
3. **URL Percent-Decoding**:
   - Parameter values containing URL percent-encoding (e.g. `%20` for spaces, `%26` for `&`, `%40` for `@`) are automatically decoded into plain text using standard URL decoding (`decodeURIComponent`).
4. **Duplicate Parameter Resolution**:
   - In the presence of multiple parameters sharing the exact same key name (e.g., `?tag=alpha&tag=beta`), the extraction assigns the first occurrence (`alpha`).
5. **Internal Storage & Optional Representation (`undefined` vs `""`)**:
   - All extracted variables are internally stored as optional (`string | undefined`).
   - **Valueless Parameter (Present & Empty)**: If a parameter key is present without an assigned value (e.g., `https://example.com/page?preview` or `?preview=`), the extracted value is `""` (empty string). The variable **is defined** with value `""`.
   - **Missing Parameter (Not Set)**: If the requested `paramKey` does not exist in the URL query string:
     - If `defaultValue` is configured, the variable is assigned `defaultValue`.
     - If `defaultValue` is omitted, the variable remains **`undefined`** (not set).
   - This distinction allows rule conditions to accurately evaluate whether a parameter was absent versus present but empty.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "query_parameter",
      "paramKey": "tenant",
      "targetVariable": "TENANT_NAME",
      "defaultValue": "public"
    },
    {
      "type": "query_parameter",
      "paramKey": "cluster",
      "targetVariable": "CLUSTER_ID"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"query_parameter"`.
- `paramKey` is required and must be a non-empty string.
- `targetVariable` is required and must match `^[a-zA-Z][a-zA-Z0-9_]*$`.
- `defaultValue` is optional.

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
    When an extractor reads query param "env" into variable "TARGET_ENV"
    Then the variable "TARGET_ENV" should equal "staging"

  Scenario: Extract URL-encoded parameter value
    Given the page URL is "https://platform.io/app?accountName=Acme%20Corporation%20LLC"
    When an extractor reads query param "accountName" into variable "ACCOUNT_NAME"
    Then the variable "ACCOUNT_NAME" should equal "Acme Corporation LLC"

  Scenario: Valueless query parameter evaluates to empty string and is defined
    Given the page URL is "https://platform.io/app?debug"
    When an extractor reads query param "debug" into variable "DEBUG_FLAG"
    Then the variable "DEBUG_FLAG" should equal ""
    And the variable "DEBUG_FLAG" should be defined

  Scenario: Valueless query parameter with equals sign evaluates to empty string
    Given the page URL is "https://platform.io/app?debug="
    When an extractor reads query param "debug" into variable "DEBUG_FLAG"
    Then the variable "DEBUG_FLAG" should equal ""
    And the variable "DEBUG_FLAG" should be defined

  Scenario: Missing query parameter without defaultValue remains undefined
    Given the page URL is "https://platform.io/app"
    When an extractor reads query param "profile" into "USER_PROFILE" without defaultValue
    Then the variable "USER_PROFILE" should not be defined

  Scenario: Missing query parameter with defaultValue assigns fallback
    Given the page URL is "https://platform.io/app"
    When an extractor reads query param "profile" into "USER_PROFILE" with defaultValue "guest"
    Then the variable "USER_PROFILE" should equal "guest"

  Scenario: Duplicate query parameter resolves to first occurrence
    Given the page URL is "https://platform.io/items?category=hardware&category=software"
    When an extractor reads query param "category" into "ITEM_CAT"
    Then the variable "ITEM_CAT" should equal "hardware"
```
