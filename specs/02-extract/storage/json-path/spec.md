# Specification: 02.2.1 - Storage JSON Path Extraction

## 1. Functional Requirements
1. **Serialized JSON Parsing**: Deserializes stringified JSON stored in `localStorage` or `sessionStorage`.
2. **Object Traversal**: Traverses nested object hierarchies using dot-notation paths (e.g. `auth.user.organization.name`) or array indices (e.g. `roles[0]`).
3. **Malformed Payload Protection**: If the storage content is not valid JSON or the specified path does not resolve to a primitive value, the operation must not throw an unhandled error and must assign the `defaultValue`.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "localStorage",
      "key": "user_session",
      "jsonPath": "user.organization.tier",
      "defaultValue": "standard",
      "targetVariable": "TIER"
    }
  ]
}
```

### JSON Compatibility Contract
- `jsonPath` is optional. It is a dot-delimited string of object properties, with `[n]` for array indices (for example `user.roles[0]`).
- `jsonPath` is never stored as `""`. A cleared JSON Path field removes the key.
- The extraction `type` is `localStorage` or `sessionStorage`. The legacy `source` field is read when `type` is missing.
- A JSON Path that ends on a string gives that string. A number or boolean gives its text form. An object, an array, `null` or a missing segment gives the `defaultValue`.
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

  Scenario: Array index in the path
    Given the page localStorage has key "user_session" with content '{"user":{"roles":["admin","dev"]}}'
    When an extractor targets key "user_session" with path "user.roles[0]" into "$ROLE"
    Then the variable "$ROLE" should equal "admin"

  Scenario: Path ends on an object
    Given the page localStorage has key "user_session" with content '{"user":{"a":1}}'
    When an extractor targets key "user_session" with path "user" into "$U" with defaultValue "none"
    Then the variable "$U" should equal "none"
```
