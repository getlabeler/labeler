# Specification: 02.2.1 - Storage JSON Path Extraction

## 1. Functional Requirements
1. **Serialized JSON Parsing**: Deserializes stringified JSON stored in `localStorage` or `sessionStorage`.
2. **Object Traversal**: Traverses nested object hierarchies using dot-notation paths (e.g. `auth.user.organization.name`) or array indices (e.g. `roles[0]`).
3. **Malformed Payload Protection**: If the storage content is not valid JSON or the specified path does not resolve to a primitive value, the operation must not throw an unhandled error and must assign the `defaultValue`.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractors": [
    {
      "targetVariable": "$TIER",
      "source": "localStorage",
      "key": "user_session",
      "jsonPath": "user.organization.tier",
      "defaultValue": "standard"
    }
  ]
}
```

### JSON Compatibility Contract
- `jsonPath` is a dot-delimited string representing object properties to traverse.
- If `jsonPath` is omitted, the raw string value of `key` is assigned directly.
- `defaultValue` ensures compatibility if nested object structures change in client apps.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @storage @json-path
Feature: Storage JSON Path Extraction
  As a rule creator
  I want to query nested fields inside serialized JSON in localStorage
  So that complex modern auth state can supply label variables

  Scenario: Traverse nested JSON object in localStorage
    Given the page localStorage has key "user_session" with content:
      """
      {
        "user": {
          "email": "dev@corp.com",
          "organization": {
            "name": "Acme Widgets",
            "tier": "enterprise-sandbox"
          }
        }
      }
      """
    When an extractor targets key "user_session" with path "user.organization.tier" into "$TIER"
    Then the variable "$TIER" should equal "enterprise-sandbox"

  Scenario: Graceful failure on malformed JSON
    Given the page localStorage has key "corrupted_key" with content "not-json-{"
    When an extractor targets key "corrupted_key" with path "data.id" into "$ID" with defaultValue "unknown"
    Then the variable "$ID" should equal "unknown"
```
