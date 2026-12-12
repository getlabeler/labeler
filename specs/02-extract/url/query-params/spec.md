# Specification: 02.1.1 - URL Query Parameter Extraction

*(Canonical specification: see `specs/02-extract/query-parameter/spec.md`.)*

## 1. Functional Requirements
1. **Query Key Lookup**: Queries the active URL search parameters (`window.location.search`) for a specific key name (`key`).
2. **URL Decoding**: Parameter values with URL percent-encoding (e.g., `%20` for spaces) are automatically decoded into plain text.
3. **Repeated Keys**: In the presence of multiple keys with the same name, the first occurrence is extracted.
4. **Optional Representation & Fallback**:
   - A valueless parameter (`?preview` or `?preview=`) resolves to `""` (defined empty string); `defaultValue` does **not** apply.
   - A missing parameter resolves to `defaultValue` if configured, or remains `undefined` (never `""`) if omitted.
5. **Optional Regex Capture**: Supports the shared `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "query",
      "key": "env",
      "targetVariable": "TARGET_ENV",
      "defaultValue": "development"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"query"`.
- `key` is required (non-blank string `/\S/`) and names the query parameter.
- `defaultValue` is optional; when omitted and the parameter is missing, the variable remains `undefined`.
- Legacy `source: "query"`, `type: "query_parameter"`, and `paramKey` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @url @query
Feature: Query Parameter Extraction
  As a rule creator
  I want to read query parameter values from the active URL
  So that I can label accounts, tenant IDs, or mock modes passed via query string

  Scenario: Extract single query parameter
    Given the page URL is "https://platform.io/app?env=staging&cluster=eu-central"
    When a query extractor reads key "env" into variable "TARGET_ENV"
    Then the variable "TARGET_ENV" should equal "staging"

  Scenario: Extract URL-encoded parameter value
    Given the page URL is "https://platform.io/app?accountName=Acme%20Corporation%20LLC"
    When a query extractor reads key "accountName" into variable "ACCOUNT_NAME"
    Then the variable "ACCOUNT_NAME" should equal "Acme Corporation LLC"

  Scenario: Query parameter not present with default fallback
    Given the page URL is "https://platform.io/app"
    When a query extractor reads key "profile" into "PROFILE" with defaultValue "guest"
    Then the variable "PROFILE" should equal "guest"

  Scenario: Query parameter not present without default stays undefined
    Given the page URL is "https://platform.io/app"
    When a query extractor reads key "profile" into "PROFILE" without defaultValue
    Then the variable "PROFILE" should not be defined
```
