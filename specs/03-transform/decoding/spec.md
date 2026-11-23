# Specification: 03.4 - String Decoding Transformations

## 1. Functional Requirements

1. **Operations**:
   - `url-decode`: Decodes percent-encoded octets in a URI string (e.g. `hello%20world` $\rightarrow$ `hello world`).
     - By default, `+` stays `+`. In paths, cookies and Base64 text, `+` is a normal character.
     - `plusAsSpace` (boolean, optional, default `false`): When `true`, `+` changes to a space before percent-decoding, as in HTML form data. A `%2B` still decodes to `+`.
   - `base64-decode`: Decodes Base64 text (e.g. `c3RhZ2luZw==` $\rightarrow$ `staging`).
     - It accepts the standard alphabet (`+`, `/`) and the URL-safe alphabet (`-`, `_`). The URL-safe alphabet is the one that JSON Web Tokens (JWTs) use.
     - Padding (`=`) is optional. When padding is present, it must be correct.
     - The decoded bytes are read as UTF-8 text.
2. **Parameters**: `url-decode` takes `plusAsSpace`. `base64-decode` takes no parameters.
3. **Reading a JWT Payload**: A JWT has three Base64url parts separated by `.` (`header.payload.signature`). To read the payload, use three steps: `split-take` with `delimiter` `.`, `side` `left`, `count` `2`; then `split-take` with `delimiter` `.`, `side` `right`, `count` `1`; then `base64-decode`. The result is the payload JSON text. The engine does not verify the signature, so the decoded payload is display information only and must not be trusted for security decisions.
4. **Failure & Optional Clearing Semantics**:
   - **Malformed URI**: If `url-decode` encounters an invalid escape sequence (e.g. `%E0%A4%A`), decoding fails $\rightarrow$ the optional is **cleared** (`undefined`).
   - **Malformed Base64**: If `base64-decode` encounters characters outside both alphabets, whitespace, incorrect padding, or a length that no Base64 text can have, decoding fails $\rightarrow$ the optional is **cleared** (`undefined`).
   - **Invalid UTF-8**: If the decoded bytes are not valid UTF-8 text, decoding fails $\rightarrow$ the optional is **cleared** (`undefined`).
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
  },
  {
    "id": "t3",
    "operation": "base64-decode",
    "sourceVariable": "JWT_PAYLOAD"
  }
]
```

### JSON Compatibility Contract
- `operation` must be `"url-decode"` or `"base64-decode"`.
- `url-decode`: `plusAsSpace` (boolean, optional, default `false`).
- `base64-decode` takes no parameters.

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

  Scenario Outline: Plus sign handling
    Given a variable "$PARAM" with value "a+b%2Bc"
    And a "url-decode" step with plusAsSpace <plusAsSpace>
    When the transformation step is executed
    Then the result should equal "<expected>"

    Examples:
      | plusAsSpace | expected |
      | false       | a+b+c    |
      | true        | a b+c    |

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

  Scenario Outline: Standard and URL-safe alphabets, with or without padding
    Given a variable "$TOKEN" with value "<encoded>"
    And a transformation step with operation "base64-decode"
    When the transformation step is executed
    Then the result should equal "<decoded>"

    Examples:
      | encoded      | decoded |
      | c3RhZ2luZw== | staging |
      | c3RhZ2luZw   | staging |
      | cHJvZD8+     | prod?>  |
      | cHJvZD8-     | prod?>  |

  Scenario: Reading the payload of a JWT
    Given a variable "$JWT" with value "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJuYW1lIjoiWm_DqyIsImVudiI6InFhIn0.c2ln"
    And transformation steps:
      | Step | sourceVariable | targetVariable | operation     | delimiter | side  | count |
      | 1    | JWT            | JWT_PAYLOAD    | split-take    | .         | left  | 2     |
      | 2    | JWT_PAYLOAD    |                | split-take    | .         | right | 1     |
      | 3    | JWT_PAYLOAD    |                | base64-decode |           |       |       |
    When the transform stage executes
    Then variable "$JWT_PAYLOAD" should equal "{\"name\":\"Zoë\",\"env\":\"qa\"}"

  Scenario: Invalid Base64 data clears optional
    Given a variable "$TOKEN" with value "not===valid@@base64"
    And a transformation step with operation "base64-decode"
    When the transformation step is executed
    Then the result should not be defined
```
