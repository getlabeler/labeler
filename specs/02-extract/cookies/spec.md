# Specification: 02.3 - Cookie Value Extraction

## 1. Functional Requirements
1. **Cookie Parsing**: Queries first-party cookies for the active page domain matching a specified cookie name.
2. **Decoding**: Cookie values with URI encoding must be decoded automatically.
3. **Missing Cookie Handling**: If the cookie is not present or has expired, the `defaultValue` must be returned.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractors": [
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
- `defaultValue` is optional; if omitted, defaults to `""`.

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
```
