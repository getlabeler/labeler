# Specification: 02.2 - URL Pathname Extraction

*(Merged into `type: "url"` with `part: "pathname"` in Schema v1; see also `specs/02-extract/url/spec.md`.)*

## 1. Functional Requirements

1. **Path Assignment**: Reads the active URL path (`window.location.pathname`) using `{ "type": "url", "part": "pathname" }` and assigns it to `targetVariable`.
2. **Exclusion of Query & Hash**:
   - Strictly extracts the pathname.
   - Query parameters (`?query=value`) and anchor hash fragments (`#target`) are excluded.
3. **Leading Slash Preservation**:
   - The extracted path always retains its leading slash `/` (e.g. `/api/v1/projects`).
   - If the current page is root, the extracted path evaluates to `"/"`.
4. **URL Percent-Decoding**:
   - Percent-encoded characters in path segments (such as `%20` for spaces, `%2F` for encoded slashes, or Unicode entities) are decoded into plain text (falling back to raw text if percent-encoding is malformed).
5. **Optional Capture & Representation**:
   - Supports optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7).
   - If the pathname is unavailable (or `capture` does not match), `defaultValue` applies if provided; otherwise the variable remains `undefined`.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "url",
      "part": "pathname",
      "targetVariable": "CURRENT_PATH",
      "defaultValue": "/"
    },
    {
      "type": "url",
      "part": "pathname",
      "capture": {
        "pattern": "^/projects/([^/]+)",
        "group": 1
      },
      "targetVariable": "PROJECT_SLUG"
    }
  ]
}
```

### JSON Compatibility Contract
- Uses `type: "url"` with `part: "pathname"`.
- Legacy `type: "path"` is removed in v1.
- `targetVariable` is required, unique per configuration, and matches `^[a-zA-Z][a-zA-Z0-9_]*$`.
- `id`, `capture`, and `defaultValue` are optional.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @path
Feature: URL Pathname Extraction Engine
  As a rule creator
  I want to assign the active page pathname to a user-defined variable
  So that I can label or filter actions according to the specific route or application section

  Scenario Outline: Extracting full pathname across various URL structures
    Given the page URL is "<url>"
    When a url extraction targets part "pathname" into variable "<targetVar>"
    Then the variable "<targetVar>" should equal "<expectedPath>"

    Examples:
      | url                                                               | targetVar    | expectedPath                     |
      | https://app.example.com/console/settings                          | CURRENT_PATH | /console/settings                |
      | https://app.example.com/                                          | ROOT_PATH    | /                                |
      | https://app.example.com/orgs/marketing/reports?tab=q4#executive   | CLEAN_PATH   | /orgs/marketing/reports          |
      | https://app.example.com/projects/Alpha%20Project/overview         | DECODED_PATH | /projects/Alpha Project/overview |

  Scenario: Pathname extraction isolates query string and hash fragments
    Given the page URL is "https://platform.io/clusters/prod-east/nodes?status=active#metrics"
    When a url extraction targets part "pathname" into variable "NODE_PATH"
    Then the variable "NODE_PATH" should equal "/clusters/prod-east/nodes"
    And the variable "NODE_PATH" should not contain "?status=active"
    And the variable "NODE_PATH" should not contain "#metrics"
```
