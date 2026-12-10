# Specification: 02 - Extract Stage

## 1. Functional Requirements

1. **Multiplicity (`0:m`)**: A rule may define zero or more extractions (`extractions` array). If 0 extractions are declared, execution advances directly to Step 3 (Transform) or Step 4 (Action).
2. **Dynamic Data Extraction**: Extracts dynamic site attributes and assigns them to user-defined variables.
3. **Data Types**: Every extraction specifies a concrete `type`. `type` matches case-insensitively (`localStorage` and `localstorage` are the same type). The current types are:
   - `domain`: Tokenizes site hostnames into standard hierarchy components (`TLD`, `DOMAIN`, `SUBDOMAIN_1`, `SUBDOMAIN_2`, `SUBDOMAIN_3`, `SUBDOMAIN_N`) with **Public Suffix List (PSL)** awareness.
   - `path`: Assigns the entire URL path (`window.location.pathname`) to the target variable.
   - `query_parameter`: Extracts the decoded value of a specific query parameter (`paramKey`).
   - `url`: Reads a URL component or a regex capture from the URL (`specs/02-extract/url/spec.md`).
   - `cookie`: Reads one first-party cookie by name (`specs/02-extract/cookies/spec.md`).
   - `localStorage` and `sessionStorage`: Read one web storage key, optionally through a JSON Path (`specs/02-extract/storage/spec.md`).
   - `meta`: Reads the `content` of one `<meta>` element in the document head, found by its `name` or `property` (`specs/02-extract/meta-tag/spec.md`).
   - Legacy alias: older configurations write the type in a `source` field. When `type` is missing, the engine reads `source` instead. A save from the editor writes `type` and removes `source`.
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
6. **Key-Scoped Access (cookies, web storage and meta elements)**:
   - The extension reads a cookie, web storage value or meta element only for a key that a configuration with a matching trigger references. References come from extractions (`key`, and for meta extractions `key` with its `metaAttribute`), legacy `accessor` banner content (`cookie.<name>`, `localStorage.<key>`, `sessionStorage.<key>`) and legacy banner template tokens (`{{cookie.<name>}}`, `{{localStorage.<key>}}`, `{{sessionStorage.<key>}}`).
   - Exception: legacy cookie or storage `rules` are part of matching. Their keys are read for every configuration that the rules could apply to, before the extension knows whether the configuration matches.
   - The extension never lists storage keys (no `length` or `key(i)` loops), never builds a map of all cookies and never lists all meta elements. A cookie is found by scanning `document.cookie` for the requested name only.
   - A value that is read in one evaluation is cached for that evaluation only. The cache is discarded after the evaluation and never kept between evaluations.
   - Blocked or unavailable storage gives `null` for the read, so the extraction applies its `defaultValue`. A read never throws.
   - The keys from this rule are the **watched keys** for live values (`specs/02-extract/live-values/spec.md`).
7. **Shared Pattern Capture (pattern-bearing extractions)**:
   - Every pattern-bearing extraction (`url`, `cookie`, `localStorage`, `sessionStorage`, `meta`) uses the same regex capture rules when `pattern` is set.
   - `pattern` runs on the shared linear-time RE2 engine (`specs/spec.md` requirement 6). An invalid pattern is logged (without logging the extracted value) and yields `undefined`, so `defaultValue` applies.
   - `captureName` (optional, `^[A-Za-z0-9_]+$`) selects a named capture group (`(?<name>...)` or `(?P<name>...)`). When both `captureName` and `captureIndex` are present, `captureName` takes precedence.
   - `captureIndex` (optional integer ≥ 0) selects a positional capture group: `0` selects the whole match, and `N` (`N >= 1`) selects numbered capture group `N`.
   - When neither `captureName` nor `captureIndex` is set, the result is capture group 1 if the pattern has capture groups, or the whole match otherwise.
   - If the pattern does not match, the requested group does not exist, or the selected group did not take part in the match, the result is `undefined` and `defaultValue` applies. If the selected group participated and matched an empty string, the result is `""`.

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
    },
    {
      "type": "localStorage",
      "key": "user_session",
      "jsonPath": "user.organization.tier",
      "defaultValue": "standard",
      "targetVariable": "TIER"
    },
    {
      "type": "cookie",
      "key": "account_type",
      "targetVariable": "ACCOUNT"
    }
  ]
}
```

Standard stored form of a web storage extraction:

```json
{ "type": "localStorage" | "sessionStorage", "key": "<key>", "jsonPath"?: "<path>", "pattern"?: "<regex>", "captureIndex"?: 1, "captureName"?: "<name>", "defaultValue"?: "<value>", "targetVariable": "<NAME>" }
```

Standard stored form of a cookie extraction (`specs/02-extract/cookies/spec.md`):

```json
{ "type": "cookie", "key": "<name>", "jsonPath"?: "<path>", "pattern"?: "<regex>", "captureIndex"?: 1, "captureName"?: "<name>", "defaultValue"?: "<value>", "targetVariable": "<NAME>" }
```

### JSON Compatibility Contract
- `extractions` is optional and defaults to `[]`.
- `type` is required and must be one of `"domain"`, `"path"`, `"query_parameter"`, `"url"`, `"cookie"`, `"localStorage"`, `"sessionStorage"`, `"meta"` (case-insensitive). When `type` is missing, the legacy `source` field is read in its place.
- `targetVariable` is required for all extraction types.
- For `type: "domain"`, `sourceVariable` is required (`"TLD" | "DOMAIN" | "SUBDOMAIN_1" | "SUBDOMAIN_2" | "SUBDOMAIN_3" | "SUBDOMAIN_N"`). If `"SUBDOMAIN_N"`, `subdomainIndex` is required ($\ge 1$).
- For `type: "query_parameter"`, `paramKey` is required.
- For `type: "cookie"`, `"localStorage"` and `"sessionStorage"`, `key` is required and must not be empty. `jsonPath`, `pattern`, `captureIndex` and `captureName` are optional.
- For `type: "meta"`, `key` is required and must not be empty. `metaAttribute` (`"name"` or `"property"`, default `"name"`), `pattern`, `captureIndex` and `captureName` are optional (`specs/02-extract/meta-tag/spec.md`).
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

  @key-scoped
  Scenario: No configuration uses cookies or storage
    Given no configuration references a cookie or a web storage key
    When the page is evaluated
    Then no cookie and no web storage value should be read

  @key-scoped
  Scenario: Only the referenced storage key is read
    Given the page localStorage has keys "tenant" and "auth_token"
    And the matching configuration extracts localStorage key "tenant"
    When the page is evaluated
    Then only localStorage key "tenant" should be read
    And it should be read once in that evaluation

  @key-scoped
  Scenario: A configuration whose trigger does not match reads nothing
    Given a configuration that extracts cookie "env" and triggers on "other.example.com"
    And the page is "https://app.example.com/"
    When the page is evaluated
    Then no cookie should be read

  @key-scoped
  Scenario: Legacy rules read their keys before matching is known
    Given a legacy configuration with the rule cookie "env" equals "prod"
    When the page is evaluated
    Then cookie "env" should be read to decide whether the configuration matches

  @key-scoped
  Scenario: Legacy banner content reads only its referenced keys
    Given the matching legacy configuration has a template banner "{{cookie.x}} / {{localStorage.y}}"
    When the page is evaluated
    Then only cookie "x" and localStorage key "y" should be read

  @key-scoped
  Scenario: Blocked storage gives the default value
    Given reading localStorage throws a SecurityError
    And the matching configuration extracts localStorage key "env" with defaultValue "fallback"
    When the page is evaluated
    Then the variable "env" should equal "fallback"
    And no error should reach the page
```
