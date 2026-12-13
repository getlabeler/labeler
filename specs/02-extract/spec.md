# Specification: 02 - Extract Stage

## 1. Functional Requirements

1. **Multiplicity (`0:m`)**: A configuration may define zero or more extractions (`extractions` array). If 0 extractions are declared, execution advances directly to Step 3 (Transform) or Step 4 (Action).
2. **Dynamic Data Extraction**: Extracts dynamic site attributes and assigns them to unique user-defined variables.
3. **Extraction Types (`kebab-case`, strict discriminated union on `type`)**: Every extraction specifies one exact canonical `type`:
   - `domain`: Extracts Public Suffix List (PSL) domain parts (`part: "tld" | "domain"`, `specs/02-extract/domain/spec.md`).
   - `subdomain`: Extracts the 1-based right-to-left subdomain label (`index?: integer >= 1`, default `1`, `specs/02-extract/domain/spec.md`).
   - `url`: Reads a URL component (`part: "href" | "hostname" | "pathname" | "port" | "hash"`, `specs/02-extract/url/spec.md`, `specs/02-extract/path/spec.md`).
   - `query`: Extracts the decoded value of a specific URL search parameter (`key`, `specs/02-extract/query-parameter/spec.md`).
   - `cookie`: Reads one first-party cookie by name (`key`, optional `jsonPath`, `specs/02-extract/cookies/spec.md`).
   - `local-storage` and `session-storage`: Read one web storage key (`key`), optionally through `jsonPath` (`specs/02-extract/storage/spec.md`).
   - `meta`: Reads the `content` of one `<meta>` element in `<head>` matched by `key` and `attribute` (`"name"` or `"property"`, default `"name"`), optionally through `jsonPath` (`specs/02-extract/meta-tag/spec.md`).
   - `title`: Reads the page's own title (`document.title` form), never a title changed by a `browser-tab` action. It has no key (`specs/02-extract/title/spec.md`).
4. **Variable Naming & Uniqueness**:
   - Variables are user-defined and stored without the `$` prefix (`^[a-zA-Z][a-zA-Z0-9_]*$`).
   - **Unique `targetVariable`:** Every extraction in a configuration must write to a distinct `targetVariable` (Layer 2 validation error on duplicate `targetVariable`). To combine or fall back across multiple sources, extract into separate variables and use the `coalesce` transformation (`specs/03-transform/fallbacks/spec.md`).
   - Downstream template interpolation exclusively uses `{{$VAR_NAME}}` (e.g., `{{$MY_VAR}}`).
5. **Internal Optional Storage (`undefined` vs Empty `""`)**:
   - All user-defined variables are stored internally as optional (`string | undefined`).
   - If an extraction target is not found on the page (or `jsonPath` / `capture` yields no value):
     - If `defaultValue` is provided in the configuration, the variable is assigned `defaultValue`.
     - If no `defaultValue` is provided, the variable is **`undefined`** (not defined/not set).
   - If an extraction target exists and contains an empty string (such as a valueless query parameter `?debug` or `<meta name="x" content="">`), the variable is assigned `""` (empty string) and `defaultValue` does **not** apply.
   - A missing value is never stored as `""`. Only display output (banner text, tab title) renders an `undefined` variable as empty text. The stored variable stays `undefined`, so downstream transforms and predicates can tell **not set** from **empty**.
6. **Key-Scoped Access (cookies, web storage, and meta elements)**:
   - The extension reads a cookie, web storage value, or meta element only for a `key` that a configuration with a matching trigger references in its `extractions` (`cookie`, `local-storage`, `session-storage`, `meta`).
   - The extension never lists storage keys (no `length` or `key(i)` loops), never builds a map of all cookies, and never lists all meta elements. A cookie is found by scanning `document.cookie` for the requested name only.
   - A value read in one evaluation is cached for that evaluation only and discarded immediately after.
   - Blocked or unavailable storage gives `null` for the read, so the extraction applies its `defaultValue` (or stays `undefined`). A read never throws.
   - The keys from this rule are the **watched keys** for live values (`specs/02-extract/live-values/spec.md`).
   - The page title is read for an extraction only when a configuration with a matching trigger has a `title` extraction. The page title is then a watched value too.
7. **Universal Regex Capture (`capture`)**:
   - **Every** extraction type (`domain`, `subdomain`, `url`, `query`, `cookie`, `local-storage`, `session-storage`, `meta`, `title`) supports the optional `capture: { pattern, group? }` object, applied after reading the raw value (and after `jsonPath` when set).
   - `capture.pattern` (non-blank string `/\S/`) runs on the shared linear-time RE2 engine (`specs/spec.md` requirement 6) and is validated in Layer 2. If an invalid pattern reaches the engine at runtime, it is logged (without logging the extracted value) and yields `undefined`, so `defaultValue` applies.
   - `capture.group` (optional) selects either:
     - a positional capture group (`integer >= 0`: `0` = full match, `N >= 1` = numbered group `N`), or
     - a named capture group (`string` matching `^[A-Za-z0-9_]+$`, matching `(?<name>...)` or `(?P<name>...)`).
   - When `capture.group` is omitted, the result is capture group 1 if the pattern has capture groups, or the full match (`0`) otherwise.
   - If the pattern does not match, the requested group does not exist, or the selected group did not take part in the match, the result is `undefined` and `defaultValue` applies. If the selected group participated and matched `""`, the result is `""`.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "id": "ext-tld",
      "type": "domain",
      "part": "tld",
      "targetVariable": "SITE_TLD"
    },
    {
      "id": "ext-env",
      "type": "subdomain",
      "index": 1,
      "targetVariable": "ENV_NAME",
      "defaultValue": "prod"
    },
    {
      "id": "ext-cluster",
      "type": "subdomain",
      "index": 2,
      "targetVariable": "CLUSTER_ID"
    },
    {
      "id": "ext-path",
      "type": "url",
      "part": "pathname",
      "targetVariable": "CURRENT_PATH"
    },
    {
      "id": "ext-tenant",
      "type": "query",
      "key": "tenant",
      "targetVariable": "TENANT_ID",
      "defaultValue": "public"
    },
    {
      "id": "ext-tier",
      "type": "local-storage",
      "key": "user_session",
      "jsonPath": "user.organization.tier",
      "defaultValue": "standard",
      "targetVariable": "TIER"
    },
    {
      "id": "ext-account",
      "type": "cookie",
      "key": "account_type",
      "capture": {
        "pattern": "^acct_([a-z0-9]+)$",
        "group": 1
      },
      "targetVariable": "ACCOUNT"
    },
    {
      "id": "ext-user",
      "type": "meta",
      "key": "user-login",
      "attribute": "name",
      "targetVariable": "USER_LOGIN"
    },
    {
      "id": "ext-project",
      "type": "title",
      "capture": {
        "pattern": "– (.+?) – Google Cloud console$",
        "group": 1
      },
      "targetVariable": "PROJECT"
    }
  ]
}
```

### JSON Compatibility Contract
- `extractions` is optional and defaults to `[]`.
- Every extraction is a strict object discriminated by `type` (`"domain"`, `"subdomain"`, `"url"`, `"query"`, `"cookie"`, `"local-storage"`, `"session-storage"`, `"meta"`, `"title"`). Unknown properties are rejected.
- Shared fields on every variant:
  - `id` (optional non-blank string `/\S/`): stable editor row key; editor always writes it.
  - `targetVariable` (required `^[a-zA-Z][a-zA-Z0-9_]*$`): unique within the configuration (Layer 2 error on duplicates).
  - `defaultValue` (optional string).
  - `capture` (optional `{ pattern: /\S/, group?: integer >= 0 | /^[A-Za-z0-9_]+$/ }`).
- Variant-specific fields:
  - `domain`: `part` (`"tld"` | `"domain"`, required).
  - `subdomain`: `index` (optional integer ≥ 1, default `1`).
  - `url`: `part` (`"href"` | `"hostname"` | `"pathname"` | `"port"` | `"hash"`, required).
  - `query`: `key` (required non-blank string `/\S/`).
  - `cookie`, `local-storage`, `session-storage`: `key` (required `/\S/`), `jsonPath` (optional `/\S/`).
  - `meta`: `key` (required `/\S/`), `attribute` (optional `"name"` | `"property"`, default `"name"`), `jsonPath` (optional `/\S/`).
  - `title`: no variant-specific fields (only the shared fields).
- Legacy fields (`source`, `sourceVariable`, `subdomainIndex`, `subdomainLevel`, `paramKey`, `metaAttribute`, flat `pattern`/`captureIndex`/`captureName`, `type: "path"`, `type: "query_parameter"`, camelCase `localStorage`/`sessionStorage`) are not accepted in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @stage2
Feature: Variable Extraction Engine
  As a rule creator
  I want to extract dynamic webpage data into unique named variables
  So that visual actions can reflect dynamic environment data (e.g., account IDs, subdomains)

  Scenario: Zero extractions executes cleanly
    Given an enabled configuration with 0 extractions
    When the extraction stage runs
    Then no variables should be stored
    And the pipeline should advance immediately to the next stage

  Scenario: Multiple variable extractions across domain, subdomain, url, and query
    Given the page URL is "https://sub2.sub1.example.co.uk/org/dashboard?tenant=acme_corp"
    And extractions configured as:
      | type      | part     | index | key    | targetVariable |
      | domain    | tld      |       |        | SITE_TLD       |
      | subdomain |          | 1     |        | ENV_NAME       |
      | subdomain |          | 2     |        | CLUSTER_ID     |
      | url       | pathname |       |        | APP_PATH       |
      | query     |          |       | tenant | TENANT_ID      |
    When the extraction stage runs
    Then the variable "SITE_TLD" should equal "co.uk"
    And the variable "ENV_NAME" should equal "sub1"
    And the variable "CLUSTER_ID" should equal "sub2"
    And the variable "APP_PATH" should equal "/org/dashboard"
    And the variable "TENANT_ID" should equal "acme_corp"

  Scenario: Duplicate extraction targetVariable fails Layer 2 validation
    Given a configuration with two extractions both targeting "EMAIL"
    When Layer 2 semantic validation runs
    Then validation must fail with a duplicate targetVariable error for "EMAIL"

  Scenario: Missing extraction target remains undefined when no defaultValue is configured
    Given the page URL is "https://example.com/home" without query parameter "team"
    And an extraction for "TEAM_NAME" with type "query" and key "team"
    When the extraction stage runs
    Then the variable "TEAM_NAME" should not be defined

  Scenario: Missing extraction target applies defaultValue when configured
    Given the page URL is "https://example.com/home" without query parameter "team"
    And an extraction for "TEAM_NAME" with type "query", key "team", and defaultValue "default-team"
    When the extraction stage runs
    Then the variable "TEAM_NAME" should equal "default-team"

  Scenario: Valueless query parameter evaluates to empty string instead of undefined
    Given the page URL is "https://example.com/home?preview"
    And an extraction for "PREVIEW_MODE" with type "query" and key "preview"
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
    And the matching configuration extracts local-storage key "tenant"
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
  Scenario: Blocked storage gives the default value
    Given reading localStorage throws a SecurityError
    And the matching configuration extracts local-storage key "env" with defaultValue "fallback"
    When the page is evaluated
    Then the variable "env" should equal "fallback"
    And no error should reach the page
```
