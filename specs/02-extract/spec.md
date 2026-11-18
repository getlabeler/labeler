# Specification: 02 - Extract Stage

## 1. Functional Requirements
1. **Multiplicity (`0:m`)**: A rule may define zero or more extractions (`extractions` array). If 0 extractions are declared, execution advances directly to Step 3 (Transform) or Step 4 (Action).
2. **Dynamic Data Extraction**: Queries dynamic page values and stores them in named variables (e.g. `$MY_SUBDOMAIN`, `$TENANT_ID`).
3. **Supported Sources**:
   - `url`: Reads URL properties (hostname, pathname, hash) or captures regex groups.
   - `query`: Parses query parameter strings from the URL.
   - `localStorage`: Reads keys or JSON paths from client `window.localStorage`.
   - `sessionStorage`: Reads keys or JSON paths from client `window.sessionStorage`.
   - `cookie`: Reads named cookies from the page session.
4. **Variable Assignment**:
   - Variable names must begin with `$` followed by uppercase alphanumeric characters or underscores (e.g., `$REGION_ID`).
5. **Fallback Handling**: If an extraction target does not exist or evaluates to `null`/`undefined`, the configured `defaultValue` must be assigned.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "targetVariable": "$ENV",
      "source": "url",
      "key": "hostname",
      "defaultValue": "unknown-host"
    },
    {
      "targetVariable": "$TENANT",
      "source": "query",
      "key": "tenant",
      "defaultValue": "public"
    },
    {
      "targetVariable": "$ROLE",
      "source": "cookie",
      "key": "user_role",
      "defaultValue": "viewer"
    }
  ]
}
```

### JSON Compatibility Contract
- `extractions` is optional and defaults to `[]`.
- `targetVariable` is required and must begin with `$`.
- `source` is required (`"url"`, `"query"`, `"cookie"`, `"localStorage"`, `"sessionStorage"`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract
Feature: Variable Extraction Engine
  As a rule creator
  I want to extract dynamic webpage data into named variables
  So that visual actions can reflect dynamic environment data (e.g., account IDs, subdomains)

  Scenario: Zero extractions executes cleanly
    Given an active rule with 0 extractions
    When the extraction stage runs
    Then no variables should be stored
    And the pipeline should advance immediately to the next stage

  Scenario: Multiple variable extractions in one rule
    Given the page URL is "https://beta-eu.app.com/workspace?tenant=acme_corp"
    And the page cookie contains "user_role=administrator"
    And extractions configured as:
      | targetVariable | source | key       |
      | $ENV           | url    | hostname  |
      | $TENANT        | query  | tenant    |
      | $ROLE          | cookie | user_role |
    When the extraction stage runs
    Then the variable "$ENV" should equal "beta-eu.app.com"
    And the variable "$TENANT" should equal "acme_corp"
    And the variable "$ROLE" should equal "administrator"

  Scenario: Graceful handling of missing extraction targets
    Given the page URL is "https://app.com/home" without query parameter "team"
    And an extraction for "$TEAM" with source "query", key "team", and defaultValue "default-team"
    When the extraction stage runs
    Then the variable "$TEAM" should equal "default-team"
```
