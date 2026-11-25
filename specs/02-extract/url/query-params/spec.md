# Specification: 02.1.1 - URL Query Parameter Extraction

## 1. Functional Requirements
1. **Query Key Lookup**: Queries the active URL search parameters for a specific key name.
2. **URL Decoding**: Parameter values with URL percent-encoding (e.g., `%20` for spaces) must be automatically decoded into plain text.
3. **Repeated Keys**: In the presence of multiple keys with the same name, the first occurrence must be extracted.
4. **Fallback Value**: If the parameter is missing from the URL, the specified `defaultValue` must be returned.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "targetVariable": "TARGET_ENV",
      "source": "query",
      "key": "env",
      "defaultValue": "development"
    }
  ]
}
```

### JSON Compatibility Contract
- When `source` is `"query"`, `key` is required and indicates the parameter name.
- `defaultValue` is optional; if not specified, it defaults to `""`.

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
    When an extractor reads query param "env" into variable "$TARGET_ENV"
    Then the variable "$TARGET_ENV" should equal "staging"

  Scenario: Extract URL-encoded parameter value
    Given the page URL is "https://platform.io/app?accountName=Acme%20Corporation%20LLC"
    When an extractor reads query param "accountName" into variable "$ACCOUNT_NAME"
    Then the variable "$ACCOUNT_NAME" should equal "Acme Corporation LLC"

  Scenario: Query parameter not present with default fallback
    Given the page URL is "https://platform.io/app"
    When an extractor reads query param "profile" into "$PROFILE" with defaultValue "guest"
    Then the variable "$PROFILE" should equal "guest"
```
