# Specification: 02.1 - Domain Extraction

## 1. Functional Requirements

1. **Host Deconstruction**: Deconstructs the site's fully-qualified domain name (FQDN / hostname) into structured hierarchical components without requiring regular expressions.
2. **Public Suffix List (PSL) Awareness**:
   - Extraction resolves multi-part public suffixes accurately using the Public Suffix List.
   - For example, with `app.dev.example.co.uk`:
     - `TLD` is `co.uk` (effective public suffix).
     - `DOMAIN` is `example` (the private second-level/registrable domain label immediately preceding the TLD).
     - Subdomains are indexed right-to-left relative to `DOMAIN`.
   - The list includes its private section (for example `github.io`, `s3.amazonaws.com`): these count as public suffixes.
   - A TLD that is not on the list (for example `internal`, `test`) is one label, and every label to its left is kept: `api.eu.corp.internal` gives `TLD` `internal`, `DOMAIN` `corp`, `SUBDOMAIN_1` `eu`, `SUBDOMAIN_2` `api`.
   - Internationalised names use the browser's form of the hostname, which is punycode, for every variable. `пример.рф` gives `HOSTNAME` `xn--e1afmkfd.xn--p1ai`, `DOMAIN` `xn--e1afmkfd` and `TLD` `xn--p1ai`. (Before content-script/task-02, `TLD` alone came back in Unicode, `рф`.)
3. **Port Isolation**: Any port number in the address (e.g., `:8080`, `:3000`) is stripped prior to domain evaluation.
4. **Predefined Source Variables**:
   Users map predefined structural domain variables into their own user-defined variable names:
   - `HOSTNAME`: The full hostname without the port (e.g., `app.staging.example.com`, or `10.0.0.5` on an IP host). The side panel shows this option as "Full Domain".
   - `TLD`: The effective top-level domain suffix based on PSL (e.g., `com`, `org`, `co.uk`, `com.au`).
   - `DOMAIN`: The primary second-level domain name immediately preceding the TLD (e.g., `example` in `sub2.sub1.example.com`).
   - `SUBDOMAIN_1`: The first subdomain label immediately preceding `DOMAIN` (e.g., `sub1` in `sub2.sub1.example.com`).
   - `SUBDOMAIN_2`: The second subdomain label immediately preceding `SUBDOMAIN_1` (e.g., `sub2` in `sub2.sub1.example.com`).
   - `SUBDOMAIN_3`: The third subdomain label preceding `SUBDOMAIN_2`.
   - `SUBDOMAIN_N`: Dynamic N-th subdomain label with an additional integer input $N \ge 1$ (`subdomainIndex`).
5. **Hierarchical Example Model**:
   ```text
   SUBDOMAIN_2 . SUBDOMAIN_1 . DOMAIN  . TLD
       │             │           │        │
     "sub2"        "sub1"    "example"  "co.uk"
   ```
6. **Dynamic Subdomain Indexing (`SUBDOMAIN_N`)**:
   - `subdomainIndex: 1` extracts `SUBDOMAIN_1`
   - `subdomainIndex: 2` extracts `SUBDOMAIN_2`
   - `subdomainIndex: 3` extracts `SUBDOMAIN_3`
   - `subdomainIndex: N` extracts the N-th subdomain level counting right-to-left from `DOMAIN`.
7. **Case Normalization**: All domain components are normalized to lowercase prior to extraction.
8. **Missing Subdomains & Optional Representation**:
   - If a requested subdomain level does not exist (e.g., requesting `SUBDOMAIN_2` on `sub1.example.com`):
     - If `defaultValue` is configured, it is assigned.
     - If `defaultValue` is omitted, the variable remains **`undefined`** (not set).
9. **IP Address and `localhost` Hosts**:
   - Many systems have only an IP address and no DNS name. IPv4 (`10.0.0.5`), IPv6 (`2001:db8::1`) and bracketed IPv6 with a port (`[::1]:8080`) are supported.
   - An IP address has no domain hierarchy. It is never split into `TLD`, `DOMAIN` or `SUBDOMAIN_*` parts. These variables get `defaultValue`, or stay `undefined`.
   - `HOSTNAME` is the IP address without brackets and without the port (e.g., `::1`).
   - `localhost` follows the same rule: it has no `TLD`, `DOMAIN` or subdomains.
10. **Legacy Source Values**: Older configurations store `"domain"` (the "Full Domain" option), `"subdomain1"`, `"subdomain2"`, `"subdomain3"` or `"subdomain_n"`, in `sourceVariable` or `subdomainLevel`. These are normalized: `"domain"` becomes `HOSTNAME`, and `"subdomainN"` becomes `SUBDOMAIN_N`. Spec values are accepted in any letter case.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "domain",
      "sourceVariable": "TLD",
      "targetVariable": "SITE_TLD"
    },
    {
      "type": "domain",
      "sourceVariable": "DOMAIN",
      "targetVariable": "COMPANY_DOMAIN"
    },
    {
      "type": "domain",
      "sourceVariable": "SUBDOMAIN_1",
      "targetVariable": "APP_ENV",
      "defaultValue": "prod"
    },
    {
      "type": "domain",
      "sourceVariable": "SUBDOMAIN_2",
      "targetVariable": "REGION"
    },
    {
      "type": "domain",
      "sourceVariable": "SUBDOMAIN_N",
      "subdomainIndex": 4,
      "targetVariable": "SHARD_ID",
      "defaultValue": "shard-0"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"domain"`.
- `sourceVariable` must be one of `"HOSTNAME"`, `"TLD"`, `"DOMAIN"`, `"SUBDOMAIN_1"`, `"SUBDOMAIN_2"`, `"SUBDOMAIN_3"`, `"SUBDOMAIN_N"`.
- `subdomainIndex` is required when `sourceVariable` is `"SUBDOMAIN_N"`, and must be an integer $\ge 1$.
- `targetVariable` is required and must match `^[a-zA-Z][a-zA-Z0-9_]*$`.
- `defaultValue` is optional.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @domain
Feature: Domain Extraction Engine
  As a rule creator
  I want to extract domain and subdomain levels into named variables
  So that I can label applications based on multi-tenant or multi-tier host hierarchies

  Scenario Outline: Standard domain hierarchy extraction with PSL support
    Given the page URL is "<url>"
    When an extraction targets source variable "<sourceVar>" into variable "<targetVar>"
    Then the variable "<targetVar>" should equal "<expectedValue>"

    Examples:
      | url                                      | sourceVar    | targetVar | expectedValue |
      | https://sub2.sub1.example.com/app        | TLD          | TOP_TLD   | com           |
      | https://sub2.sub1.example.com/app        | DOMAIN       | S_DOMAIN  | example       |
      | https://sub2.sub1.example.com/app        | SUBDOMAIN_1  | SUB_ONE   | sub1          |
      | https://sub2.sub1.example.com/app        | SUBDOMAIN_2  | SUB_TWO   | sub2          |
      | https://sub3.sub2.sub1.example.com/app   | SUBDOMAIN_3  | SUB_THREE | sub3          |
      | https://sub1.company.co.uk/portal        | TLD          | UK_TLD    | co.uk         |
      | https://sub1.company.co.uk/portal        | DOMAIN       | UK_DOMAIN | company       |
      | https://sub1.company.co.uk/portal        | SUBDOMAIN_1  | UK_SUB1   | sub1          |

  Scenario: Dynamic SUBDOMAIN_N integer indexing
    Given the page URL is "https://beta.eu-west.corp.internal.example.org:8443/home"
    When an extraction targets "SUBDOMAIN_N" with index 1 into "SUB_1"
    And an extraction targets "SUBDOMAIN_N" with index 2 into "SUB_2"
    And an extraction targets "SUBDOMAIN_N" with index 3 into "SUB_3"
    And an extraction targets "SUBDOMAIN_N" with index 4 into "SUB_4"
    Then the variable "SUB_1" should equal "internal"
    And the variable "SUB_2" should equal "corp"
    And the variable "SUB_3" should equal "eu-west"
    And the variable "SUB_4" should equal "beta"

  Scenario: Missing subdomain remains undefined when no defaultValue is specified
    Given the page URL is "https://example.com/welcome"
    When an extraction targets "SUBDOMAIN_1" into "ENV" without defaultValue
    Then the variable "ENV" should not be defined

  Scenario: Missing subdomain assigns defaultValue when provided
    Given the page URL is "https://example.com/welcome"
    When an extraction targets "SUBDOMAIN_1" into "ENV" with defaultValue "production"
    Then the variable "ENV" should equal "production"

  Scenario: Port number is ignored during domain parsing
    Given the page URL is "https://staging.acme.net:3000/dashboard"
    When an extraction targets "DOMAIN" into "MY_DOMAIN"
    And an extraction targets "SUBDOMAIN_1" into "MY_SUB"
    Then the variable "MY_DOMAIN" should equal "acme"
    And the variable "MY_SUB" should equal "staging"

  Scenario: HOSTNAME extracts the full hostname without the port
    Given the page URL is "https://app.staging.example.com:8443/x"
    When an extraction targets "HOSTNAME" into "HOST"
    Then the variable "HOST" should equal "app.staging.example.com"

  Scenario Outline: IP address hosts are not split into domain parts
    Given the page URL is "<url>"
    When an extraction targets "HOSTNAME" into "HOST"
    And an extraction targets "DOMAIN" into "MY_DOMAIN" with defaultValue "internal"
    And an extraction targets "TLD" into "MY_TLD" without defaultValue
    Then the variable "HOST" should equal "<host>"
    And the variable "MY_DOMAIN" should equal "internal"
    And the variable "MY_TLD" should not be defined

    Examples:
      | url                         | host        |
      | http://10.0.0.5/            | 10.0.0.5    |
      | http://10.0.0.5:8080/admin  | 10.0.0.5    |
      | http://[2001:db8::1]/       | 2001:db8::1 |
      | http://[::1]:8080/          | ::1         |
      | http://localhost:3000/app   | localhost   |

  Scenario: Legacy "Full Domain" value maps to HOSTNAME
    Given the page URL is "https://app.staging.example.com/x"
    When a legacy extraction has sourceVariable "domain" into "HOST"
    Then the variable "HOST" should equal "app.staging.example.com"
```
