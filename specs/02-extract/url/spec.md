# Specification: 02.1 - URL Extraction

## 1. Functional Requirements
1. **Component Retrieval**: Extracts standard URL properties from the current page address:
   - `hostname`: Fully qualified domain name (e.g. `alpha.internal.net`).
   - `pathname`: Full URL path (e.g. `/orgs/engineering/settings`).
   - `port`: Port number string (e.g. `3000`).
   - `hash`: URL anchor fragment including `#` (e.g. `#security`).
2. **Decoding**: All path and hash segments must be safely decoded using URL decoding (`decodeURIComponent`).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractors": [
    {
      "targetVariable": "$HOST",
      "source": "url",
      "key": "hostname"
    },
    {
      "targetVariable": "$FULL_PATH",
      "source": "url",
      "key": "pathname"
    }
  ]
}
```

### JSON Compatibility Contract
- When `source` is `"url"`, `key` must be one of `"hostname"`, `"pathname"`, `"port"`, or `"hash"`.
- If `key` is omitted, `hostname` is assumed as default.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @url
Feature: URL Component Extraction
  As a rule creator
  I want to extract standard URL components into variables
  So that I can label pages based on domain or path hierarchies

  Scenario Outline: Extracting specific URL properties
    Given the page URL is "https://alpha.internal.net:3000/orgs/engineering/settings#security"
    When an extractor targets property "<property>" into variable "<varName>"
    Then the variable "<varName>" should be "<expectedValue>"

    Examples:
      | property | varName    | expectedValue              |
      | hostname | $HOST      | alpha.internal.net         |
      | port     | $PORT      | 3000                       |
      | pathname | $FULL_PATH | /orgs/engineering/settings |
      | hash     | $SECTION   | #security                  |
```
