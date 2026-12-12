# Specification: 01.1 - Host Matching

## 1. Functional Requirements
1. **Hostname Matching**: Evaluates the page hostname (and optional port if present in `pattern`) against a configured `host` pattern string.
2. **Case-Insensitive Comparison**: Host comparisons are always case-insensitive. `host` triggers do not accept a `caseSensitive` field (browsers lowercase URL hostnames before matching).
3. **Exact Host `www.` Equivalence**: When `pattern` contains no `*` wildcard and `includeSubdomains` is `false` or omitted, exact host matching treats a leading `www.` as equivalent: `example.com` matches both `example.com` and `www.example.com`, and `www.example.com` matches `example.com`.
4. **Input Normalization & Ports**:
   - In the side panel editor, standard URL protocols (`http://`, `https://`) and trailing paths are stripped automatically if entered by the user.
   - Port numbers (e.g. `:3000`) are ignored unless explicitly included in `pattern` (e.g. `localhost:3000` or `localhost:*`).

---

## 2. Configuration Schema (JSON)

Host triggers are declared as items within the configuration's `triggers` array:

```json
{
  "triggers": [
    {
      "type": "host",
      "pattern": "console.cloud.example.com"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"host"`.
- `pattern` must be a non-blank string (`/\S/`) representing a host, `host:port`, IP literal, or `*` wildcard glob.
- `includeSubdomains` is optional (boolean, default `false`).
- Unknown properties (such as `matchType`, `caseSensitive`, or `includeApex`) are rejected.

---

## 3. Acceptance Criteria & Validation

```gherkin
@trigger @host
Feature: Exact Host Matching
  As a user
  I want rules to match exact hostnames
  So that labels are scoped specifically to targeted web services

  Scenario: Exact hostname match without protocol or path
    Given a host trigger with pattern "console.cloud.example.com"
    When the active tab URL is "https://console.cloud.example.com/projects"
    Then the trigger evaluation should be true

  Scenario: Exact host www equivalence
    Given a host trigger with pattern "example.com"
    When the active tab URL is "https://www.example.com/dashboard"
    Then the trigger evaluation should be true

  Scenario: Hostname mismatch
    Given a host trigger with pattern "console.cloud.example.com"
    When the active tab URL is "https://billing.cloud.example.com/projects"
    Then the trigger evaluation should be false

  Scenario: Case-insensitive hostname matching
    Given a host trigger with pattern "portal.dev.net"
    When the active tab URL is "https://PORTAL.DEV.NET/index.html"
    Then the trigger evaluation should be true
```
