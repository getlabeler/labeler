# Specification: 03.4 - String Decoding Transformations

## 1. Functional Requirements

1. **Operations**:
   - `url-decode`: Decodes percent-encoded octets in a URI string (e.g. `hello%20world` $\rightarrow$ `hello world`).
   - `base64-decode`: Decodes standard Base64-encoded ASCII strings (e.g. `c3RhZ2luZw==` $\rightarrow$ `staging`).
2. **Parameters**: None.
3. **Failure & Optional Clearing Semantics**:
   - **Malformed URI**: If `url-decode` encounters an invalid escape sequence (e.g. `%E0%A4%A`), decoding fails $\rightarrow$ the optional is **cleared** (`undefined`).
   - **Malformed Base64**: If `base64-decode` encounters non-base64 characters or invalid padding, decoding fails $\rightarrow$ the optional is **cleared** (`undefined`).
   - Under no circumstances will a decoding failure throw an unhandled error or break the evaluation pipeline.

---

## 2. Configuration Schema (JSON)

```json
[
  {
    "id": "t1",
    "operation": "url-decode",
    "sourceVariable": "QUERY_PARAM",
    "targetVariable": "DECODED_PARAM"
  },
  {
    "id": "t2",
    "operation": "base64-decode",
    "sourceVariable": "SESSION_B64",
    "targetVariable": "SESSION_JSON"
  }
]
```

### JSON Compatibility Contract
- `operation` must be `"url-decode"` or `"base64-decode"`.
- These operations take no parameters.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @decoding
Feature: URL and Base64 Decoding Transformations
  As a rule creator
  I want to decode URL components and Base64 payloads
  So that encoded query parameters and tokens become legible in banners

  Scenario: Successful URL decoding
    Given a variable "$PARAM" with value "admin%2Fuser%20portal%3Fenv%3Dqa"
    And a transformation step with operation "url-decode"
    When the transformation step is executed
    Then the result should equal "admin/user portal?env=qa"

  Scenario: Malformed URL sequence clears optional
    Given a variable "$PARAM" with value "%E0%A4%A"
    And a transformation step with operation "url-decode"
    When the transformation step is executed
    Then the result should not be defined

  Scenario: Successful Base64 decoding
    Given a variable "$TOKEN" with value "cHJvZC1jbHVzdGVyLTAx"
    And a transformation step with operation "base64-decode"
    When the transformation step is executed
    Then the result should equal "prod-cluster-01"

  Scenario: Invalid Base64 data clears optional
    Given a variable "$TOKEN" with value "not===valid@@base64"
    And a transformation step with operation "base64-decode"
    When the transformation step is executed
    Then the result should not be defined
```
