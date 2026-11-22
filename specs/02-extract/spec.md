# Specification: 02 - Extract Stage

## 1. Functional Requirements

1. **Multiplicity (`0:m`)**: A rule may define zero or more extractions (`extractions` array). If 0 extractions are declared, execution advances directly to Step 3 (Transform) or Step 4 (Action).
2. **Dynamic Data Extraction**: Extracts dynamic site attributes and assigns them to user-defined variables.
3. **Data Types**: Every extraction specifies a concrete `type`. The initial core types are:
   - `domain`: Tokenizes site hostnames into standard hierarchy components (`TLD`, `DOMAIN`, `SUBDOMAIN_1`, `SUBDOMAIN_2`, `SUBDOMAIN_3`, `SUBDOMAIN_N`) with **Public Suffix List (PSL)** awareness.
   - `path`: Assigns the entire URL path (`window.location.pathname`) to the target variable.
   - `query_parameter`: Extracts the decoded value of a specific query parameter (`paramKey`).
   *(Future extended types include `cookie`, `storage`, and `regex_capture`)*.
4. **Variable Naming Standard**:
   - Variables are user-defined.
   - Supported characters: `snake_case`, uppercase `A-Z`, lowercase `a-z`, digits `0-9`, and underscores `_` (`^[a-zA-Z][a-zA-Z0-9_]*$`).
   - Downstream template interpolation exclusively uses the `{{$VAR_NAME}}` format (e.g., `{{$MY_VAR}}`).
5. **Internal Optional Storage (`undefined` vs Empty `""`)**:
   - All user-defined variables are stored internally as optional (`string | undefined`).
   - If an extraction target is not found on the page:
     - If a `defaultValue` is provided in the configuration, the variable is assigned `defaultValue`.
     - If no `defaultValue` is provided, the variable is **`undefined`** (not defined/not set).
   - If an extraction target exists but contains no value (such as a valueless query parameter `?debug`), the variable is assigned `""` (empty string).
   - This ensures downstream transforms and action predicates can differentiate between **not set** (`undefined`) and **empty** (`""`).
   - A missing value is never stored as `""`. Only display output (banner text, tab title) shows an `undefined` variable as empty text. The stored variable stays `undefined`, so a later check can tell **not set** from **empty**.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "domain",
      "sourceVariable": "SUBDOMAIN_1",
      "targetVariable": "ENV_NAME",
      "defaultValue": "prod"
    },
    {
      "type": "domain",
      "sourceVariable": "SUBDOMAIN_N",
      "subdomainIndex": 2,
      "targetVariable": "CLUSTER_ID"
    },
    {
      "type": "path",
      "targetVariable": "CURRENT_PATH"
    },
    {
      "type": "query_parameter",
      "paramKey": "tenant",
      "targetVariable": "TENANT_ID",
      "defaultValue": "public"
    }
  ]
}
```

### JSON Compatibility Contract
- `extractions` is optional and defaults to `[]`.
- `type` is required and must be one of `"domain"`, `"path"`, `"query_parameter"`.
- `targetVariable` is required for all extraction types.
- For `type: "domain"`, `sourceVariable` is required (`"TLD" | "DOMAIN" | "SUBDOMAIN_1" | "SUBDOMAIN_2" | "SUBDOMAIN_3" | "SUBDOMAIN_N"`). If `"SUBDOMAIN_N"`, `subdomainIndex` is required ($\ge 1$).
- For `type: "query_parameter"`, `paramKey` is required.
- `defaultValue` is optional across all types.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @stage2
Feature: Variable Extraction Engine
  As a rule creator
  I want to extract dynamic webpage data into named variables
  So that visual actions can reflect dynamic environment data (e.g., account IDs, subdomains)

  Scenario: Zero extractions executes cleanly
    Given an active rule with 0 extractions
    When the extraction stage runs
    Then no variables should be stored
    And the pipeline should advance immediately to the next stage

  Scenario: Multiple variable extractions across domain, path, and query parameters
    Given the page URL is "https://sub2.sub1.example.co.uk/org/dashboard?tenant=acme_corp"
    And extractions configured as:
      | type            | sourceVariable | paramKey | targetVariable |
      | domain          | TLD            |          | SITE_TLD       |
      | domain          | SUBDOMAIN_1    |          | ENV_NAME       |
      | domain          | SUBDOMAIN_2    |          | CLUSTER_ID     |
      | path            |                |          | APP_PATH       |
      | query_parameter |                | tenant   | TENANT_ID      |
    When the extraction stage runs
    Then the variable "SITE_TLD" should equal "co.uk"
    And the variable "ENV_NAME" should equal "sub1"
    And the variable "CLUSTER_ID" should equal "sub2"
    And the variable "APP_PATH" should equal "/org/dashboard"
    And the variable "TENANT_ID" should equal "acme_corp"

  Scenario: Missing extraction target remains undefined when no defaultValue is configured
    Given the page URL is "https://example.com/home" without query parameter "team"
    And an extraction for "TEAM_NAME" with type "query_parameter" and paramKey "team"
    When the extraction stage runs
    Then the variable "TEAM_NAME" should not be defined

  Scenario: Missing extraction target applies defaultValue when configured
    Given the page URL is "https://example.com/home" without query parameter "team"
    And an extraction for "TEAM_NAME" with type "query_parameter", paramKey "team", and defaultValue "default-team"
    When the extraction stage runs
    Then the variable "TEAM_NAME" should equal "default-team"

  Scenario: Valueless query parameter evaluates to empty string instead of undefined
    Given the page URL is "https://example.com/home?preview"
    And an extraction for "PREVIEW_MODE" with type "query_parameter" and paramKey "preview"
    When the extraction stage runs
    Then the variable "PREVIEW_MODE" should equal ""
    And the variable "PREVIEW_MODE" should be defined
```
