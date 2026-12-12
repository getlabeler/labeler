# Specification: 01.1.1 - Subdomain & Wildcard Host Matching

## 1. Functional Requirements
1. **Wildcard Globs (`*`)**: A `host` trigger's `pattern` may contain `*` wildcard globs to match subdomains, prefixes, or ports:
   - `*.staging.example.com` matches subdomains (`app.staging.example.com`, `eu.api.staging.example.com`) and does **not** match the apex `staging.example.com`.
   - `pr-*.preview.io` matches prefix patterns (`pr-102.preview.io`).
   - `localhost:*` matches any port on `localhost`.
2. **Apex + Subdomains (`includeSubdomains: true`)**: Setting `includeSubdomains: true` on a host pattern (e.g. `pattern: "preview.myapp.com", includeSubdomains: true`) matches both the apex host (`preview.myapp.com`) and any subdomain (`pr-102.preview.myapp.com`, `eu.pr-102.preview.myapp.com`).
3. **Redundant Combination Warning**: Layer 2 semantic validation emits a non-blocking **warning** when a `host` trigger has a `pattern` starting with `*.` and `includeSubdomains: true` (prefer `pattern: "example.com", includeSubdomains: true` for apex + subdomains, or `pattern: "*.example.com"` for subdomains only).

---

## 2. Configuration Schema (JSON)

Subdomain and wildcard host triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "host",
      "pattern": "*.preview.myapp.com"
    },
    {
      "type": "host",
      "pattern": "prod.myapp.com",
      "includeSubdomains": true
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"host"`.
- `pattern` is a non-blank string (`/\S/`) and may include `*` wildcard globs.
- `includeSubdomains` is optional (boolean, default `false`).
- Legacy `type: "wildcard"`, `matchType: "subdomain"`, and `includeApex` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @host @wildcard
Feature: Subdomain and Wildcard Host Matching
  As a developer working with dynamic preview environments
  I want wildcard and subdomain host triggers
  So that ephemeral deployments (PR environments) automatically inherit staging labels

  Scenario Outline: Evaluating host wildcard and includeSubdomains patterns
    Given a host trigger with pattern "<pattern>" and includeSubdomains is <includeSubdomains>
    When the active tab hostname is "<hostname>"
    Then the trigger match result should be <expected>

    Examples:
      | pattern              | includeSubdomains | hostname                      | expected |
      | *.preview.myapp.com  | false             | pr-102.preview.myapp.com      | true     |
      | *.preview.myapp.com  | false             | preview.myapp.com             | false    |
      | preview.myapp.com    | true              | preview.myapp.com             | true     |
      | preview.myapp.com    | true              | pr-102.preview.myapp.com      | true     |
      | tenant-*.staging.io  | false             | tenant-acme.staging.io        | true     |
      | tenant-*.staging.io  | false             | other-acme.staging.io         | false    |

  Scenario: Warning when wildcard prefix is combined with includeSubdomains
    Given a host trigger with pattern "*.example.com" and includeSubdomains true
    When Layer 2 semantic validation runs
    Then validation should succeed with a warning advising against combining "*." with includeSubdomains
```
