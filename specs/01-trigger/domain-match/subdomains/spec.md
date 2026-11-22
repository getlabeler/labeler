# Specification: 01.1.1 - Subdomain & Wildcard Matching

## 1. Functional Requirements
1. **Wildcard Resolution**: The wildcard character `*` represents one or more DNS label segments (e.g., `*.staging.example.com` matches `app.staging.example.com` and `eu.api.staging.example.com`).
2. **Apex Domain Policy**: The `includeApex` boolean flag determines whether the root domain itself matches the wildcard rule (e.g., whether `*.example.com` matches `example.com`).
3. **Prefix Matching**: Wildcards can appear at the start of a domain segment (e.g., `pr-*.preview.io`).

---

## 2. Configuration Schema (JSON)

Subdomain triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "domain",
      "pattern": "*.preview.myapp.com",
      "matchType": "subdomain",
      "includeApex": false
    }
  ]
}
```

### JSON Compatibility Contract
- When `matchType` is `"subdomain"`, `pattern` must contain a wildcard expression `*`.
- Configurations declaring `type: "wildcard"` are normalized to `type: "domain", matchType: "subdomain"`.
- `includeApex` is optional and defaults to `false`.
- Legacy configurations declaring `"trigger": { ... }` (singular) must be accepted and normalized.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @domain @wildcard
Feature: Wildcard Subdomain Matching
  As a developer working with dynamic preview environments
  I want wildcard subdomain triggers
  So that ephemeral deployments (PR environments) automatically inherit staging labels

  Scenario Outline: Evaluating wildcard subdomain patterns
    Given a trigger with pattern "<pattern>" and includeApex is <includeApex>
    When the active tab hostname is "<hostname>"
    Then the trigger match result should be <expected>

    Examples:
      | pattern                 | includeApex | hostname                      | expected |
      | *.preview.myapp.com     | false       | pr-102.preview.myapp.com      | true     |
      | *.preview.myapp.com     | false       | preview.myapp.com             | false    |
      | *.preview.myapp.com     | true        | preview.myapp.com             | true     |
      | tenant-*.staging.io     | false       | tenant-acme.staging.io        | true     |
      | tenant-*.staging.io     | false       | other-acme.staging.io         | false    |
```
