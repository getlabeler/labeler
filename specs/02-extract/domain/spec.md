# Specification: 02.1 - Domain & Subdomain Extraction

## 1. Functional Requirements

1. **Host Deconstruction**: Deconstructs the site's fully-qualified domain name (FQDN / hostname) into structured hierarchical components without requiring regular expressions, split into two structural extraction types:
   - `type: "domain"` with `part: "tld" | "domain"`
   - `type: "subdomain"` with optional `index` (integer ≥ 1, default `1`)
   - To extract the full hostname (including IP addresses and `localhost`), use `{ "type": "url", "part": "hostname" }` (`specs/02-extract/url/spec.md`).
2. **Public Suffix List (PSL) Awareness**:
   - Extraction resolves multi-part public suffixes accurately using the Public Suffix List.
   - For example, with `app.dev.example.co.uk`:
     - `domain` with `part: "tld"` is `co.uk` (effective public suffix).
     - `domain` with `part: "domain"` is `example` (the registrable second-level domain label immediately preceding the TLD).
     - `subdomain` labels are indexed 1-based right-to-left relative to `domain`: `index: 1` is `dev`, `index: 2` is `app`.
   - The list includes its private section (for example `github.io`, `s3.amazonaws.com`): these count as public suffixes.
   - A TLD that is not on the list (for example `internal`, `test`) is one label, and every label to its left is kept: `api.eu.corp.internal` gives `tld` = `internal`, `domain` = `corp`, `subdomain` `index: 1` = `eu`, `index: 2` = `api`.
   - Internationalised names use the browser's punycode form of the hostname for every part (`пример.рф` gives `domain` = `xn--e1afmkfd` and `tld` = `xn--p1ai`).
3. **Port Isolation**: Any port number in the address (e.g., `:8080`, `:3000`) is stripped prior to domain evaluation.
4. **Hierarchical Example Model**:
   ```text
   subdomain(2) . subdomain(1) . domain(domain) . domain(tld)
        │              │               │               │
      "sub2"         "sub1"        "example"        "co.uk"
   ```
5. **Case Normalization**: All domain and subdomain components are normalized to lowercase prior to extraction.
6. **Optional Capture**: Both `domain` and `subdomain` extractions support the shared optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).
7. **Missing Parts & Optional Representation**:
   - If a requested subdomain level does not exist (e.g., requesting `index: 2` on `sub1.example.com`):
     - If `defaultValue` is configured, it is assigned.
     - If `defaultValue` is omitted, the variable remains **`undefined`** (not set).
8. **IP Address and `localhost` Hosts**:
   - IPv4 (`10.0.0.5`), IPv6 (`2001:db8::1`), bracketed IPv6 with a port (`[::1]:8080`), and `localhost` have no domain hierarchy.
   - `domain` (`tld`, `domain`) and `subdomain` extractions on IP addresses or `localhost` yield `defaultValue`, or stay `undefined`.
   - Use `{ "type": "url", "part": "hostname" }` to read an IP address or `localhost` hostname.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "domain",
      "part": "tld",
      "targetVariable": "SITE_TLD"
    },
    {
      "type": "domain",
      "part": "domain",
      "targetVariable": "COMPANY_DOMAIN"
    },
    {
      "type": "subdomain",
      "index": 1,
      "targetVariable": "APP_ENV",
      "defaultValue": "prod"
    },
    {
      "type": "subdomain",
      "index": 2,
      "targetVariable": "REGION"
    },
    {
      "type": "subdomain",
      "index": 4,
      "targetVariable": "SHARD_ID",
      "defaultValue": "shard-0"
    }
  ]
}
```

### JSON Compatibility Contract
- `domain` extraction:
  - `type` must be `"domain"`.
  - `part` is required and must be `"tld"` or `"domain"`. (`"hostname"` is not valid on `domain`; use `type: "url", part: "hostname"`.)
- `subdomain` extraction:
  - `type` must be `"subdomain"`.
  - `index` is optional (integer ≥ 1, default `1`).
- Both variants accept optional `id`, required unique `targetVariable` (`^[a-zA-Z][a-zA-Z0-9_]*$`), optional `defaultValue`, and optional `capture`.
- Legacy `sourceVariable` (`HOSTNAME`, `TLD`, `DOMAIN`, `SUBDOMAIN_1..3`, `SUBDOMAIN_N`), `subdomainIndex`, and `subdomainLevel` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @domain
Feature: Domain & Subdomain Extraction Engine
  As a rule creator
  I want to extract domain and subdomain levels into named variables
  So that I can label applications based on multi-tenant or multi-tier host hierarchies

  Scenario Outline: Standard domain hierarchy extraction with PSL support
    Given the page URL is "<url>"
    When a domain extraction reads part "<part>" into variable "<targetVar>"
    Then the variable "<targetVar>" should equal "<expectedValue>"

    Examples:
      | url                               | part   | targetVar | expectedValue |
      | https://sub2.sub1.example.com/app | tld    | TOP_TLD   | com           |
      | https://sub2.sub1.example.com/app | domain | S_DOMAIN  | example       |
      | https://sub1.company.co.uk/portal | tld    | UK_TLD    | co.uk         |
      | https://sub1.company.co.uk/portal | domain | UK_DOMAIN | company       |

  Scenario: Dynamic 1-based subdomain indexing
    Given the page URL is "https://beta.eu-west.corp.internal.example.org:8443/home"
    When a subdomain extraction reads index 1 into "SUB_1"
    And a subdomain extraction reads index 2 into "SUB_2"
    And a subdomain extraction reads index 3 into "SUB_3"
    And a subdomain extraction reads index 4 into "SUB_4"
    Then the variable "SUB_1" should equal "internal"
    And the variable "SUB_2" should equal "corp"
    And the variable "SUB_3" should equal "eu-west"
    And the variable "SUB_4" should equal "beta"

  Scenario: Missing subdomain remains undefined when no defaultValue is specified
    Given the page URL is "https://example.com/welcome"
    When a subdomain extraction reads index 1 into "ENV" without defaultValue
    Then the variable "ENV" should not be defined

  Scenario: Missing subdomain assigns defaultValue when provided
    Given the page URL is "https://example.com/welcome"
    When a subdomain extraction reads index 1 into "ENV" with defaultValue "production"
    Then the variable "ENV" should equal "production"

  Scenario: Port number is ignored during domain parsing
    Given the page URL is "https://staging.acme.net:3000/dashboard"
    When a domain extraction reads part "domain" into "MY_DOMAIN"
    And a subdomain extraction reads index 1 into "MY_SUB"
    Then the variable "MY_DOMAIN" should equal "acme"
    And the variable "MY_SUB" should equal "staging"

  Scenario Outline: IP address and localhost hosts are not split into domain parts
    Given the page URL is "<url>"
    When a url extraction reads part "hostname" into "HOST"
    And a domain extraction reads part "domain" into "MY_DOMAIN" with defaultValue "internal"
    And a domain extraction reads part "tld" into "MY_TLD" without defaultValue
    Then the variable "HOST" should equal "<host>"
    And the variable "MY_DOMAIN" should equal "internal"
    And the variable "MY_TLD" should not be defined

    Examples:
      | url                        | host        |
      | http://10.0.0.5/           | 10.0.0.5    |
      | http://10.0.0.5:8080/admin | 10.0.0.5    |
      | http://[2001:db8::1]/      | 2001:db8::1 |
      | http://[::1]:8080/         | ::1         |
      | http://localhost:3000/app  | localhost   |
```
