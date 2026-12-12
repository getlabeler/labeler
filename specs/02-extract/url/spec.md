# Specification: 02.1 - URL Extraction

## 1. Functional Requirements
1. **Component Retrieval**: Extracts standard URL properties from the current page address via `type: "url"` and required `part`:
   - `href`: Full URL string (e.g. `https://alpha.internal.net:3000/orgs/engineering/settings#security`).
   - `hostname`: Hostname without port or brackets (e.g. `alpha.internal.net`, `10.0.0.5`, `::1`, `localhost`). This is the canonical way to read the full hostname.
   - `pathname`: Full URL path with leading `/` (e.g. `/orgs/engineering/settings`, see `specs/02-extract/path/spec.md`).
   - `port`: Port number string (e.g. `3000`, or `undefined` / `defaultValue` when the URL has no explicit port).
   - `hash`: URL anchor fragment including `#` (e.g. `#security`, or `undefined` / `defaultValue` when no hash is present).
2. **Decoding**: `pathname` and `hash` are percent-decoded safely (`decodeURIComponent`, falling back to the raw string if malformed).
3. **Optional Regex Capture**: Supports the shared `capture: { pattern, group? }` (`specs/02-extract/url/regex-capture/spec.md`).

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "url",
      "part": "hostname",
      "targetVariable": "HOST"
    },
    {
      "type": "url",
      "part": "pathname",
      "targetVariable": "FULL_PATH"
    },
    {
      "type": "url",
      "part": "href",
      "targetVariable": "FULL_URL"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"url"`.
- `part` is required and must be one of `"href"`, `"hostname"`, `"pathname"`, `"port"`, or `"hash"`.
- Accepts optional `id`, required unique `targetVariable`, optional `defaultValue`, and optional `capture`.
- Legacy `source: "url"`, `key` on `url` extractions, and `type: "path"` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @url
Feature: URL Component Extraction
  As a rule creator
  I want to extract standard URL components into variables
  So that I can label pages based on host, path, port, hash, or full URL

  Scenario Outline: Extracting specific URL parts
    Given the page URL is "https://alpha.internal.net:3000/orgs/engineering/settings#security"
    When a url extractor targets part "<part>" into variable "<varName>"
    Then the variable "<varName>" should be "<expectedValue>"

    Examples:
      | part     | varName   | expectedValue                                                    |
      | href     | FULL_URL  | https://alpha.internal.net:3000/orgs/engineering/settings#security |
      | hostname | HOST      | alpha.internal.net                                               |
      | port     | PORT      | 3000                                                             |
      | pathname | FULL_PATH | /orgs/engineering/settings                                       |
      | hash     | SECTION   | #security                                                        |
```
