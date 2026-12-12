# Specification: 02.2.1 - JSON Path Extraction (`jsonPath`)

## 1. Functional Requirements
1. **Serialized JSON Parsing**: Deserializes stringified JSON stored in `local-storage`, `session-storage`, `cookie`, or `meta` extractions when `jsonPath` is set.
2. **Object Traversal**: Traverses nested object hierarchies using dot-notation paths (e.g. `auth.user.organization.name`) or array indices (e.g. `roles[0]`).
3. **Malformed Payload Protection**: If the value is not valid JSON or the specified path does not resolve to a primitive value (string, number, or boolean), the operation must not throw an unhandled error and must yield `undefined` (so `defaultValue` applies if set).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "local-storage",
      "key": "user_session",
      "jsonPath": "user.organization.tier",
      "defaultValue": "standard",
      "targetVariable": "TIER"
    }
  ]
}
```

### JSON Compatibility Contract
- `jsonPath` is optional on `cookie`, `local-storage`, `session-storage`, and `meta` extractions. When present, it must be a non-blank string (`/\S/`). A cleared JSON Path field removes the key.
- A JSON Path that ends on a string gives that string. A number or boolean gives its text form. An object, an array, `null`, or a missing segment yields `undefined` (applying `defaultValue` if set).
- If `jsonPath` is omitted, the raw string value of `key` is used directly (before optional `capture`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @storage @json-path
Feature: Storage JSON Path Extraction
  As a rule creator
  I want to query nested fields inside serialized JSON in storage, cookies, or meta tags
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
    When a local-storage extractor targets key "user_session" with jsonPath "user.organization.tier" into "TIER"
    Then the variable "TIER" should equal "enterprise-sandbox"

  Scenario: Graceful failure on malformed JSON
    Given the page localStorage has key "corrupted_key" with content "not-json-{"
    When a local-storage extractor targets key "corrupted_key" with jsonPath "data.id" into "ID" with defaultValue "unknown"
    Then the variable "ID" should equal "unknown"

  Scenario: Array index in the path
    Given the page localStorage has key "user_session" with content '{"user":{"roles":["admin","dev"]}}'
    When a local-storage extractor targets key "user_session" with jsonPath "user.roles[0]" into "ROLE"
    Then the variable "ROLE" should equal "admin"

  Scenario: Path ends on an object
    Given the page localStorage has key "user_session" with content '{"user":{"a":1}}'
    When a local-storage extractor targets key "user_session" with jsonPath "user" into "U" with defaultValue "none"
    Then the variable "U" should equal "none"
```
